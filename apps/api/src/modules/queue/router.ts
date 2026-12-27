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
import { before, queueOrder, queuePolicy } from './queuePolicy';
import { publish } from '../../realtime/events';
import { randomUUID } from 'node:crypto';
import { notify, notifyNext, messages } from './notices';
export const queue = Router();
queue.get(
  '/me/departments',
  authenticated,
  roles('DOCTOR', 'NURSE', 'RECEPTIONIST', 'QUEUE_MANAGER', 'ADMIN'),
  validate(),
  async (_req, res) => {
    const user = res.locals.user;
    res.json(
      await db.department.findMany({
        where: {
          hospitalId: user.hospitalId,
          hospital: { isActive: true },
          isActive: true,
          ...(user.role === 'NURSE'
            ? { nurseAssignments: { some: { userId: user.id } } }
            : {}),
          ...(user.role === 'DOCTOR'
            ? { assignments: { some: { userId: user.id } } }
            : {}),
        },
        select: {
          id: true,
          name: true,
          code: true,
          tokenIssuanceOpen: true,
          paused: true,
          bulletin: true,
          holidays: true,
          closedDays: true,
          supportEnabled: true,
        },
      }),
    );
  },
);
queue.get(
  '/nurse/queue/:id',
  authenticated,
  roles('NURSE'),
  validate(undefined, idParam),
  async (_req, res) => {
    const actor = res.locals.user;
    const department = await db.department.findFirst({
      where: {
        id: res.locals.input.params.id,
        hospitalId: actor.hospitalId,
        isActive: true,
        hospital: { isActive: true },
        nurseAssignments: { some: { userId: actor.id } },
      },
      select: {
        tokens: {
          where: {
            serviceDate: new Date(today()),
            status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
          },
          orderBy: queueOrder,
          select: { tokenNumber: true, status: true, arrived: true },
        },
      },
    });
    if (!department) throw missing();
    res.set('Cache-Control', 'no-store').json(department.tokens);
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
  if (target === 'CALLED') {
    const [dept] = await tx.$queryRaw<
      { paused: boolean }[]
    >`SELECT paused FROM departments WHERE id=${t.departmentId}::uuid FOR SHARE`;
    if (dept?.paused) throw conflict();
    // SKIP LOCKED can pass a concurrent operation, but never a protected hold.
    if (
      await tx.opToken.count({
        where: {
          departmentId: t.departmentId,
          serviceDate: t.serviceDate,
          status: 'WAITING',
          ...before(t),
          holdUntil: { gt: new Date() },
        },
      })
    )
      throw conflict();
  }
  if (
    t.holdUntil &&
    t.holdUntil > new Date() &&
    ['CALLED', 'NO_SHOW'].includes(target)
  )
    throw conflict();
  const event = transition(
    t.status,
    target,
    actor.role,
    t.department.allowRequeue,
    reason,
  );
  const updated = await tx.opToken.update({
    where: { id },
    data: {
      status: target,
      escalatedAt: target === 'WAITING' ? null : undefined,
      receipt: target === 'COMPLETED' ? randomUUID() : undefined,
    },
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
  if (target === 'CALLED' || target === 'CANCELLED')
    await notify(tx, id, target === 'CALLED' ? messages[1] : messages[3]);
  await notifyNext(tx, updated);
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
      if (
        action === 'CALLED' &&
        ['DOCTOR', 'QUEUE_MANAGER'].includes(res.locals.user.role)
      ) {
        const t = await tx.opToken.findFirst({
          where: { id, ...scope(res.locals.user) },
        });
        if (!t) throw missing();
        if (
          t.serviceDate.toISOString().slice(0, 10) !== today() ||
          (await tx.opToken.count({
            where: {
              departmentId: t.departmentId,
              serviceDate: t.serviceDate,
              status: 'WAITING',
              ...before(t),
            },
          }))
        )
          throw conflict();
      }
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
        orderBy: queueOrder,
      });
      if (report)
        res.json({
          total: rows.length,
          counts: Object.fromEntries(
            statuses.map((s) => [s, rows.filter((t) => t.status === s).length]),
          ),
        });
      else
        res.json(
          rows.map((t) => ({
            ...summary(t),
            arrived: t.arrived,
            assistance: d.supportEnabled && t.assistance,
            note: t.note,
            hold: t.hold,
            holdUntil: t.holdUntil,
          })),
        );
    },
  );
}
