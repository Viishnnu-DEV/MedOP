import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate, HttpError } from '../../middleware/http';
import { publish, refreshCare } from '../../realtime/events';
import { limit } from '../auth/router';
import { append } from '../audit/append';
import { requireConsent } from '../consent/service';
import { missing } from '../hospitals/router';
import { seal } from '../intake/service';
import { notifyNext } from '../queue/notices';
import {
  conflict,
  forbidden,
  summary,
  today,
  type Actor,
} from '../tokens/service';
import { operation, record, validateReview, type Operation } from './record';

const params = z
  .object({
    departmentId: z.string().uuid(),
    number: z.string().min(1).max(64),
  })
  .strict();
const path = '/:departmentId/:number';
// Numbers repeat each day. Never carry a still-open editor into tomorrow's visit.
const query = z.object({ date: z.string().date() }).strict();
export const visitRouter = Router();
visitRouter.use(authenticated, roles('DOCTOR', 'NURSE'), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
async function visit(
  actor: Actor,
  locator: z.infer<typeof params>,
  date: string,
  op?: Operation,
) {
  if (date !== today()) throw missing();
  const doctor = actor.role === 'DOCTOR';
  if (!actor.hospitalId) throw forbidden();
  if (op?.kind === 'vitals' && actor.role !== 'NURSE') throw forbidden();
  if ((op?.kind === 'verify' || op?.kind === 'notes') && !doctor)
    throw forbidden();
  const hospitalId = actor.hospitalId;
  return db.$transaction(async (tx) => {
    const { departmentId, number } = locator;
    const token = await tx.opToken.findFirst({
      where: {
        hospitalId,
        departmentId,
        tokenNumber: number,
        serviceDate: new Date(date),
      },
      select: { id: true },
    });
    if (!token) throw missing();
    const tokenId = token.id;
    // Lock the same row as call-next and completion before authorizing a write.
    if (op)
      await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
    await requireConsent(tx, actor, tokenId, 'INTAKE');
    const t = await tx.opToken.findUniqueOrThrow({
      where: { id: tokenId },
      include: {
        department: { select: { publicRef: true } },
        entries: {
          orderBy: { revision: 'asc' },
          include: {
            signature: {
              select: {
                proof: { select: { anchor: { select: { status: true } } } },
              },
            },
          },
        },
        intake: {
          orderBy: { step: 'asc' },
          include: { acknowledgement: { select: { createdAt: true } } },
        },
      },
    });
    const revision = t.entries.length + t.intake.length;
    const canMove =
      t.status === 'WAITING' &&
      !t.escalatedAt &&
      (!t.holdUntil || t.holdUntil <= new Date()) &&
      !!(await tx.opToken.findFirst({
        where: {
          departmentId,
          serviceDate: t.serviceDate,
          status: 'WAITING',
          escalatedAt: null,
          sequence: { lt: t.sequence },
        },
        select: { id: true },
      }));
    if (!op)
      return {
        view: {
          ...staffRecord(record(t.intake, t.entries, doctor)),
          ...(doctor && t.entries[0]?.signature
            ? {
                formState:
                  t.entries[0].signature.proof?.anchor.status === 'CONFIRMED'
                    ? 'protected'
                    : 'pending',
              }
            : {}),
          status: t.status,
          revision,
          canMove,
          escalated: !!t.escalatedAt,
        },
      };
    if (op.revision !== revision)
      throw new HttpError(
        409,
        'STALE_VISIT',
        'Visit changed. Refresh before saving.',
      );
    const createdAt = new Date();
    let eventId: string | undefined;
    if (op.kind === 'move') {
      if (!canMove) throw conflict();
      const updated = await tx.opToken.update({
        where: { id: tokenId },
        data: { escalatedAt: createdAt },
      });
      const event = await append(
        tx,
        updated,
        t.department.publicRef,
        actor.id,
        'ORDER_ADJUSTED',
        t.status,
        undefined,
        createdAt,
      );
      eventId = event.id;
      await notifyNext(tx, updated);
    } else if (op.kind === 'verify' || op.kind === 'notes') {
      if (t.status !== 'IN_CONSULTATION') throw conflict();
      if (op.kind === 'verify')
        validateReview(record(t.intake, t.entries, true).items, op);
    }
    const meta = {
      id: randomUUID(),
      tokenId,
      createdAt,
      revision: t.entries.length + 1,
    };
    const envelope = seal({ ...meta, step: meta.revision }, 'visit', {
      op,
      actorId: actor.id,
      role: actor.role,
      eventId,
    });
    await tx.visitEntry.create({ data: { ...meta, envelope } });
    return { changed: summary(t) };
  });
}
function staffRecord({
  profile,
  items,
  history,
  assessment,
  followUp,
}: ReturnType<typeof record>) {
  return { profile, items, history, assessment, followUp };
}
visitRouter.get(path, validate(undefined, params, query), async (_req, res) => {
  const result = await visit(
    res.locals.user,
    res.locals.input.params,
    res.locals.input.query.date,
  );
  res.json(result.view);
});
visitRouter.post(
  path,
  limit(120),
  validate(operation, params, query),
  async (_req, res) => {
    const result = await visit(
      res.locals.user,
      res.locals.input.params,
      res.locals.input.query.date,
      res.locals.input.body,
    );
    if (result.changed) {
      if (res.locals.input.body.kind === 'move') publish(result.changed);
      else refreshCare(result.changed);
    }
    res.sendStatus(204);
  },
);
