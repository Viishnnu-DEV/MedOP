import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import argon2 from 'argon2';
import { id } from 'ethers';
import { z } from 'zod';
import { consentPolicy, simpleSteps as order } from '@medichain/shared';
import { db } from '../../db';
import { env } from '../../config';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { publish, changes, refreshCare } from '../../realtime/events';
import { qrHash, reference } from '../../lib/qr';
import { limit } from '../auth/router';
import { unauthorized } from '../auth/service';
import { changeConsent, requireConsent } from '../consent/service';
import { idParam, missing } from '../hospitals/router';
import { position } from '../queue/position';
import { conflict, issue, summary, today, type Actor } from '../tokens/service';
import { privateVerdict } from '../verify/private';
import { guestProfile } from '../visits/record';
import { evaluate, input, openEnvelope, readAnswer, seal } from './service';

export const simpleRouter = Router();
const cookie = {
  path: '/api/simple',
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
} as const;
const duration = 8 * 60 * 60 * 1000;
// A guest has neither a general access JWT nor a refresh credential. Both
// the HttpOnly cookie and the current tab's random key are required.
const tab = z.string().uuid();
const digest = (key: string, secret: string) =>
  qrHash(`simple:${key}:${secret}`);
const start = guestProfile.omit({ kind: true }).extend({
  hospitalId: z.string().uuid(),
  departmentId: z.string().uuid(),
  share: z.boolean(),
});
simpleRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
simpleRouter.post('/start', limit(20), validate(start), async (req, res) => {
  const key = tab.parse(req.get('X-Visit-Key'));
  const { hospitalId, departmentId, name, age, share } = start.parse(
    res.locals.input.body,
  );
  const secret = reference(),
    patientId = randomUUID();
  const ticket = await issue(
    { id: patientId, role: 'PATIENT', hospitalId: null },
    { hospitalId, departmentId },
    {
      // A retry with the same tab key cannot consume a second number.
      email: `${qrHash(key)}@guest.invalid`,
      passwordHash: await argon2.hash(reference(), { type: argon2.argon2id }),
      async initialize(tx, token) {
        await tx.session.create({
          data: {
            digest: digest(key, secret),
            userId: patientId,
            expiresAt: new Date(Date.now() + duration),
          },
        });
        if (!share) return;
        const scope = { hospitalId, patientId, dependentId: null };
        await changeConsent(
          tx,
          scope,
          { purpose: 'INTAKE', policy: consentPolicy, granted: true },
          0,
        );
        await changeConsent(
          tx,
          scope,
          { purpose: 'CARE_TEAM', policy: consentPolicy, granted: true },
          1,
        );
        const row = {
          id: randomUUID(),
          revision: 1,
          tokenId: token.id,
          createdAt: new Date(),
        };
        await tx.visitEntry.create({
          data: {
            ...row,
            envelope: seal({ ...row, step: 1 }, 'visit', {
              op: { kind: 'guest', name, age },
              actorId: patientId,
              role: 'PATIENT',
            }),
          },
        });
      },
    },
  );
  publish(ticket);
  res
    .cookie('visit', secret, { ...cookie, maxAge: duration })
    .status(201)
    .json({ tokenNumber: ticket.tokenNumber, qrImage: ticket.qrImage });
});

// Hash a stable, ordered representation of the submitted encrypted form.
// Staff acknowledgements, notes and later measurements are separate records.
export function formHash(
  salt: string,
  profile: string,
  answers: { step: number; envelope: string }[],
) {
  return id(
    JSON.stringify([
      'OP-FORM-1',
      salt,
      profile,
      answers.map((a) => [a.step, a.envelope]),
    ]),
  );
}
simpleRouter.get(
  '/verify/:id',
  authenticated,
  roles('DOCTOR'),
  limit(60),
  validate(undefined, idParam),
  async (_req, res) => {
    const tokenId = res.locals.input.params.id;
    const { profile, answers } = await db.$transaction(async (tx) => {
      await requireConsent(tx, res.locals.user, tokenId, 'INTAKE');
      const profile = await tx.visitEntry.findUnique({
        where: { tokenId_revision: { tokenId, revision: 1 } },
        include: {
          signature: { include: { proof: { include: { anchor: true } } } },
        },
      });
      const answers = await tx.intakeAnswer.findMany({
        where: { tokenId },
        orderBy: { step: 'asc' },
      });
      return { profile, answers };
    });
    const row = profile?.signature;
    if (!profile || !row?.envelope) throw missing();
    let hash: string;
    try {
      const { salt } = z
        .object({ salt: z.string().length(64) })
        .parse(
          openEnvelope(
            { ...profile, step: 1, envelope: row.envelope },
            'form-salt',
          ),
        );
      hash = formHash(salt, profile.envelope, answers);
    } catch {
      return res.json({ result: 'Changed' });
    }
    const { verdict } = await privateVerdict(row, hash);
    res.json({
      result:
        verdict === 'VERIFIED'
          ? 'Unchanged'
          : verdict === 'MISMATCH'
            ? 'Changed'
            : verdict === 'PENDING_ANCHOR'
              ? 'Pending'
              : 'Unavailable',
    });
  },
);
simpleRouter.use(limit(240), async (req, res, next) => {
  const key = tab.safeParse(req.get('X-Visit-Key'));
  if (!key.success || !req.cookies.visit) throw unauthorized();
  const session = await db.session.findUnique({
    where: { digest: digest(key.data, req.cookies.visit) },
    include: { user: { select: { isActive: true, role: true } } },
  });
  if (
    !session ||
    session.expiresAt <= new Date() ||
    !session.user.isActive ||
    session.user.role !== 'PATIENT'
  )
    throw unauthorized();
  const token = await db.opToken.findFirst({
    where: { patientId: session.userId, serviceDate: new Date(today()) },
  });
  if (!token) throw missing();
  res.locals.ticket = token;
  res.locals.digest = session.digest;
  next();
});
simpleRouter.post('/end', validate(), async (_req, res) => {
  await db.session.deleteMany({ where: { digest: res.locals.digest } });
  res.clearCookie('visit', cookie).sendStatus(204);
});
simpleRouter.get('/ticket', validate(), async (_req, res) => {
  const t = res.locals.ticket;
  res.json({
    tokenNumber: t.tokenNumber,
    status: t.status,
    ...(await position(t)),
  });
});
const answer = input.extend({ value: input.shape.value.nullable() });
const action = z.union([
  answer,
  z.object({ submit: z.literal(true) }).strict(),
]);
simpleRouter.post('/answer', validate(action), async (_req, res) => {
  const t = res.locals.ticket,
    tokenId: string = t.id;
  const actor: Actor = { id: t.patientId, role: 'PATIENT', hospitalId: null };
  const data = action.parse(res.locals.input.body);
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
    await requireConsent(tx, actor, tokenId, 'INTAKE', true);
    const profile = await tx.visitEntry.findUnique({
      where: { tokenId_revision: { tokenId, revision: 1 } },
      include: { signature: true },
    });
    if (!profile) throw missing();
    const rows = await tx.intakeAnswer.findMany({
      where: { tokenId },
      orderBy: { step: 'asc' },
    });
    if ('submit' in data) {
      if (rows.length !== order.length) throw conflict();
      if (!profile.signature) {
        const salt = randomBytes(32).toString('hex');
        await tx.privateCommitment.create({
          data: {
            entryId: profile.id,
            envelope: seal({ ...profile, step: 1 }, 'form-salt', { salt }),
            eventHash: formHash(salt, profile.envelope, rows),
          },
        });
      }
      return { submitted: true };
    }
    const step = order[data.step];
    if (step === undefined || data.step > rows.length || profile.signature)
      throw conflict();
    const payload =
      data.value === null && step >= 5
        ? {
            ...evaluate({ step: 7, value: 'Not provided' }),
            question: step === 8 ? 'How long?' : 'Skipped',
          }
        : evaluate(input.parse({ step, value: data.value }));
    if (step === 8) payload.question = 'How long?';
    const existing = rows.find((r) => r.step === step);
    if (existing) {
      if (readAnswer(existing).value !== payload.value) throw conflict();
    } else {
      const row = { id: randomUUID(), tokenId, step, createdAt: new Date() };
      await tx.intakeAnswer.create({
        data: { ...row, envelope: seal(row, 'answer', payload) },
      });
    }
    return { step: existing ? rows.length : rows.length + 1 };
  });
  refreshCare(summary(t));
  if ('submit' in data) changes.emit('commitment');
  res.json(result);
});
