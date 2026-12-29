import { createHmac, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { id, verifyTypedData, ZeroHash } from 'ethers';
import argon2 from 'argon2';
import { z } from 'zod';
import { db } from '../../db';
import { env } from '../../config';
import { authenticated, roles } from '../../middleware/auth';
import { validate, HttpError } from '../../middleware/http';
import { limit, cookies } from './router';
import { auth } from './service';
import { conflict, forbidden, type Actor } from '../tokens/service';
import { requireConsent } from '../consent/service';
import { openEnvelope, seal } from '../intake/service';
import { privateVerdict, signatureHash } from '../verify/private';
import { changes } from '../../realtime/events';
import type { Prisma } from '@prisma/client';

const actions = ['Link wallet', 'Patient login', 'Sign doctor notes'] as const;
const domain = z.object({
  name: z.literal('MediChain OP'),
  version: z.literal('1'),
  chainId: z.number().int().positive(),
});
const message = z.object({
  action: z.enum(actions),
  origin: z.string(),
  nonce: z.string().uuid(),
  expires: z.number(),
  digest: z.string(),
});
const types = {
  Authorization: [
    { name: 'action', type: 'string' },
    { name: 'origin', type: 'string' },
    { name: 'nonce', type: 'string' },
    { name: 'expires', type: 'uint256' },
    { name: 'digest', type: 'bytes32' },
  ],
};
const signature = z.string().regex(/^0x[0-9a-fA-F]{130}$/);
const response = z.object({ nonce: z.string().uuid(), signature }).strict();
const password = z.string().min(1).max(128);
const binding = response.extend({ password });
const params = z.object({ tokenId: z.string().uuid() }).strict();
const signed = z.object({ domain, message, signature, tag: z.string() });
type Challenge = Pick<z.infer<typeof signed>, 'message' | 'domain'>;
const pending = new Map<string, { data: Challenge; subject: string }>();
function challenge(
  action: (typeof actions)[number],
  subject = '',
  digest = ZeroHash,
) {
  const now = Date.now();
  for (const [key, item] of pending)
    if (item.data.message.expires <= now) pending.delete(key);
  if (pending.size >= 2000)
    throw new HttpError(429, 'BUSY', 'Try again later.');
  const nonce = randomUUID();
  const data: Challenge = {
    domain: {
      name: 'MediChain OP',
      version: '1',
      chainId: Number(process.env.CHAIN_ID ?? 31337),
    },
    message: {
      action,
      origin: new URL(env.CORS_ORIGIN).origin,
      nonce,
      expires: now + 120000,
      digest,
    },
  };
  pending.set(nonce, { data, subject });
  return { ...data, types, primaryType: 'Authorization' };
}
function recover(data: Challenge, sig: string) {
  const address = verifyTypedData(data.domain, types, data.message, sig);
  return createHmac('sha256', env.JWT_SECRET)
    .update(`wallet:v1:${address}`)
    .digest('hex');
}
function consume(
  input: z.infer<typeof response>,
  action: (typeof actions)[number],
  subject = '',
) {
  const item = pending.get(input.nonce);
  pending.delete(input.nonce);
  if (
    !item ||
    item.subject !== subject ||
    item.data.message.action !== action ||
    item.data.message.expires <= Date.now()
  )
    throw forbidden();
  try {
    return {
      ...item.data,
      signature: input.signature,
      tag: recover(item.data, input.signature),
    };
  } catch {
    throw forbidden();
  }
}
export const wallet = Router();
wallet.use(limit(40), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
wallet.post('/login/challenge', validate(), (_req, res) =>
  res.json(challenge('Patient login')),
);
wallet.post('/login', limit(10), validate(response), async (_req, res) => {
  const { tag } = consume(res.locals.input.body, 'Patient login');
  const { user, tokens } = await auth.issueWallet(tag);
  cookies(res, tokens);
  res.json({ user });
});
wallet.use(authenticated, roles('DOCTOR', 'PATIENT'));
wallet.get('/', validate(), async (_req, res) => {
  const user = await db.user.findUniqueOrThrow({
    where: { id: res.locals.user.id },
    select: { walletTag: true },
  });
  res.json({ linked: !!user.walletTag });
});
wallet.post('/link/challenge', validate(), (_req, res) =>
  res.json(challenge('Link wallet', res.locals.user.id)),
);
wallet.post(
  '/link',
  limit(5),
  validate(
    z.union([
      binding,
      z.object({ password, unlink: z.literal(true) }).strict(),
    ]),
  ),
  async (_req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: res.locals.user.id },
    });
    const body = res.locals.input.body;
    if (!(await argon2.verify(user.passwordHash, body.password)))
      throw forbidden();
    const walletTag = body.unlink
      ? null
      : consume(body, 'Link wallet', user.id).tag;
    if (walletTag && user.walletTag) throw conflict();
    await db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: user.id, walletTag: user.walletTag },
        data: { walletTag },
      });
      if (!result.count) throw conflict();
      if (!walletTag)
        await tx.session.deleteMany({ where: { userId: user.id } });
    });
    res.sendStatus(204);
  },
);

// Sign only the latest saved assessment and follow-up, never a browser draft.
async function notes(
  tx: Prisma.TransactionClient,
  actor: Actor,
  tokenId: string,
) {
  const [t] = await tx.$queryRaw<
    { status: string }[]
  >`SELECT status FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
  await requireConsent(tx, actor, tokenId, 'INTAKE');
  if (t?.status !== 'IN_CONSULTATION') throw conflict();
  const entries = await tx.visitEntry.findMany({
    where: { tokenId },
    orderBy: { revision: 'desc' },
  });
  for (const row of entries) {
    const context = { ...row, step: row.revision };
    const item = z
      .object({ actorId: z.string(), op: z.object({ kind: z.string() }) })
      .parse(openEnvelope(context, 'visit'));
    if (item.op.kind !== 'notes') continue;
    return {
      context,
      author: item.actorId,
      digest: id(JSON.stringify([4, 'NOTES', row.envelope])),
    };
  }
  throw new HttpError(409, 'NO_NOTES', 'Save doctor notes first.');
}
const path = '/notes/:tokenId';
wallet.post(
  `${path}/challenge`,
  roles('DOCTOR'),
  validate(
    z.object({ revision: z.number().int().nonnegative() }).strict(),
    params,
  ),
  async (_req, res) => {
    const actor = res.locals.user,
      { tokenId } = res.locals.input.params;
    const digest = await db.$transaction(async (tx) => {
      const note = await notes(tx, actor, tokenId);
      if (note.author !== actor.id) throw forbidden();
      const revision =
        (await tx.visitEntry.count({ where: { tokenId } })) +
        (await tx.intakeAnswer.count({ where: { tokenId } }));
      if (revision !== res.locals.input.body.revision) throw conflict();
      if (
        await tx.privateCommitment.findUnique({
          where: { entryId: note.context.id },
        })
      )
        throw conflict();
      return note.digest;
    });
    res.json(challenge('Sign doctor notes', actor.id, digest));
  },
);
wallet.post(
  path,
  roles('DOCTOR'),
  validate(response, params),
  async (_req, res) => {
    const actor = res.locals.user,
      { tokenId } = res.locals.input.params;
    const data = consume(res.locals.input.body, 'Sign doctor notes', actor.id);
    await db.$transaction(async (tx) => {
      const { context, author, digest } = await notes(tx, actor, tokenId);
      const user = await tx.user.findUniqueOrThrow({
        where: { id: actor.id },
        select: { walletTag: true },
      });
      if (author !== actor.id || user.walletTag !== data.tag) throw forbidden();
      if (digest !== data.message.digest) throw conflict();
      const envelope = seal(context, 'signature', data);
      await tx.privateCommitment.create({
        data: {
          entryId: context.id,
          envelope,
          eventHash: signatureHash(digest, envelope),
        },
      });
    });
    changes.emit('commitment');
    res.sendStatus(204);
  },
);
wallet.get(path, validate(undefined, params), async (_req, res) => {
  const { context, digest, row } = await db.$transaction(async (tx) => {
    const note = await notes(
      tx,
      res.locals.user,
      res.locals.input.params.tokenId,
    );
    const row = await tx.privateCommitment.findUnique({
      where: { entryId: note.context.id },
      include: { proof: { include: { anchor: true } } },
    });
    return { ...note, row };
  });
  if (!row?.envelope) return res.json({ verdict: 'UNSIGNED' });
  try {
    const data = signed.parse(
      openEnvelope({ ...context, envelope: row.envelope }, 'signature'),
    );
    if (
      data.message.action !== 'Sign doctor notes' ||
      data.message.digest !== digest ||
      recover(data, data.signature) !== data.tag
    )
      throw forbidden();
  } catch {
    return res.json({ verdict: 'MISMATCH' });
  }
  res.json({
    ...(await privateVerdict(row, signatureHash(digest, row.envelope))),
    signatureValid: true,
  });
});
