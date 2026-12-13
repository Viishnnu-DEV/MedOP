import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { idParam, missing } from '../hospitals/router';
import { verify } from '../verify/service';
import { runAnchor } from '../../blockchain/anchorWorker';
export const auditRouter = Router();
auditRouter.get(
  '/chain/health',
  authenticated,
  roles('ADMIN', 'AUDITOR'),
  validate(),
  async (_req, res) => {
    const token = { hospitalId: res.locals.user.hospitalId };
    const [last, pending] = await Promise.all([
      db.blockchainAnchor.findFirst({
        where: { status: 'CONFIRMED', events: { some: { token } } },
        orderBy: { confirmedAt: 'desc' },
      }),
      db.queueEvent.count({
        where: { token, anchoringStatus: { not: 'ANCHORED' } },
      }),
    ]);
    const explorer = z
      .string()
      .url()
      .startsWith('https://')
      .safeParse(process.env.EXPLORER_URL);
    res.json({
      network: process.env.CHAIN_NETWORK_NAME,
      chainId: Number(process.env.CHAIN_ID),
      address: process.env.AUDIT_CONTRACT_ADDRESS,
      last: last?.confirmedAt ?? null,
      pending,
      explorer: explorer.success ? explorer.data : null,
    });
  },
);
const select = {
  id: true,
  eventType: true,
  oldStatus: true,
  newStatus: true,
  createdAt: true,
  eventHash: true,
  anchoringStatus: true,
  batchId: true,
  leafIndex: true,
  merkleProof: true,
} as const;
auditRouter.use(
  ['/audit', '/anchors'],
  authenticated,
  roles('ADMIN', 'AUDITOR'),
);
auditRouter.get(
  '/audit/events',
  validate(
    undefined,
    undefined,
    z
      .object({ page: z.coerce.number().int().min(1).max(100000).default(1) })
      .strict(),
  ),
  async (_req, res) => {
    res.json(
      await db.queueEvent.findMany({
        where: { token: { hospitalId: res.locals.user.hospitalId } },
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (res.locals.input.query.page - 1) * 25,
        take: 25,
      }),
    );
  },
);
auditRouter.get(
  '/audit/:id',
  validate(undefined, idParam),
  async (_req, res) => {
    const e = await db.queueEvent.findFirst({
      where: {
        id: res.locals.input.params.id,
        token: { hospitalId: res.locals.user.hospitalId },
      },
      select,
    });
    if (!e) throw missing();
    res.json(e);
  },
);
auditRouter.get(
  '/audit/:id/verify',
  validate(undefined, idParam),
  async (_req, res) =>
    res.json(
      await verify(res.locals.input.params.id, res.locals.user.hospitalId),
    ),
);
auditRouter.post(
  '/audit/verify-batch/:id',
  validate(
    undefined,
    z.object({ id: z.string().regex(/^0x[0-9a-f]{64}$/) }).strict(),
  ),
  async (_req, res) => {
    const events = await db.queueEvent.findMany({
      where: {
        batchId: res.locals.input.params.id,
        token: { hospitalId: res.locals.user.hospitalId },
      },
      select: { id: true },
      orderBy: { leafIndex: 'asc' },
    });
    if (!events.length) throw missing();
    const results = [];
    for (const e of events)
      results.push(await verify(e.id, res.locals.user.hospitalId));
    res.json(results);
  },
);
auditRouter.get('/anchors', validate(), async (_req, res) =>
  res.json(
    await db.blockchainAnchor.findMany({
      where: {
        events: { some: { token: { hospitalId: res.locals.user.hospitalId } } },
      },
      orderBy: { retryAt: 'desc' },
      take: 100,
    }),
  ),
);
auditRouter.post(
  '/anchors/run',
  roles('ADMIN'),
  validate(),
  async (_req, res) => {
    await db.adminAuditLog.create({
      data: {
        actorId: res.locals.user.id,
        action: 'ANCHOR_RUN',
        targetType: 'hospital',
        targetId: res.locals.user.hospitalId,
      },
    });
    await runAnchor(undefined, res.locals.user.hospitalId);
    res.json({ processed: true });
  },
);
