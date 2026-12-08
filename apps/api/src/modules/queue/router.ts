import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { statuses, type TokenStatus } from '@medichain/shared';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { transition } from '../../lib/stateMachine';
import { append } from '../audit/append';
import { idParam, missing } from '../hospitals/router';
import { conflict, scope, summary, today, type Actor } from '../tokens/service';
import { departmentFor } from './access';
import { queuePolicy } from './queuePolicy';
import { publish } from '../../realtime/events';
export const queue = Router();
queue.get(
  '/me/departments',
  authenticated,
  roles('DOCTOR', 'RECEPTIONIST', 'QUEUE_MANAGER', 'ADMIN'),
  validate(),
  async (_req, res) => {
    const user = res.locals.user;
    res.json(
      await db.department.findMany({
        where: {
          hospitalId: user.hospitalId,
          isActive: true,
          ...(user.role === 'DOCTOR'
            ? { assignments: { some: { userId: user.id } } }
            : {}),
        },
        select: { id: true, name: true, code: true, tokenIssuanceOpen: true },
      }),
    );
  },
);
const query = z.object({ date: z.string().date().optional() }).strict();
async function apply(
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
  target: TokenStatus,
  reason?: string,
) {
  const t = await tx.opToken.findFirst({
    where: { id, ...scope(actor) },
    include: { department: true },
  });
  if (!t) throw missing();
  const event = transition(
    t.status,
    target,
    actor.role,
    t.department.allowRequeue,
    reason,
  );
  const updated = await tx.opToken.update({
    where: { id },
    data: { status: target },
  });
  await append(
    tx,
    updated,
    t.department.publicRef,
    actor.id,
    event,
    t.status,
    reason,
  );
  return summary(updated);
}
queue.patch(
  '/tokens/:id/status',
  authenticated,
  roles('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'QUEUE_MANAGER'),
  validate(
    z
      .object({
        action: z.enum(statuses),
        reason: z.string().trim().min(3).max(500).optional(),
      })
      .strict(),
    idParam,
  ),
  async (_req, res) => {
    const { id } = res.locals.input.params,
      { action, reason } = res.locals.input.body;
    const t = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${id}::uuid FOR UPDATE`;
      return apply(tx, id, res.locals.user, action, reason);
    });
    publish(t);
    res.json(t);
  },
);
queue.post(
  '/departments/:id/call-next',
  authenticated,
  roles('DOCTOR', 'QUEUE_MANAGER'),
  validate(undefined, idParam),
  async (_req, res) => {
    const d = await departmentFor(res.locals.user, res.locals.input.params.id);
    const t = await db.$transaction(async (tx) => {
      const id = await queuePolicy.next(tx, d.id, today());
      if (!id) throw conflict();
      return apply(tx, id, res.locals.user, 'CALLED');
    });
    publish(t);
    res.json(t);
  },
);
for (const report of [false, true]) {
  queue.get(
    `/departments/:id/${report ? 'report' : 'queue'}`,
    authenticated,
    validate(undefined, idParam, query),
    async (_req, res) => {
      const d = await departmentFor(
        res.locals.user,
        res.locals.input.params.id,
      );
      const where = {
        departmentId: d.id,
        serviceDate: new Date(res.locals.input.query.date ?? today()),
      };
      const rows = await db.opToken.findMany({
        where,
        orderBy: { sequence: 'asc' },
      });
      if (report)
        res.json({
          total: rows.length,
          counts: Object.fromEntries(
            statuses.map((s) => [s, rows.filter((t) => t.status === s).length]),
          ),
        });
      else res.json(rows.map(summary));
    },
  );
}
