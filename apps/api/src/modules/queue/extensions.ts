import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { announcements, comments, notes, statuses } from '@medichain/shared';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { idParam, missing } from '../hospitals/router';
import { limit } from '../auth/router';
import { scope, summary, today, conflict } from '../tokens/service';
import { departmentFor } from './access';
import { verify } from '../verify/service';
import { append } from '../audit/append';
import { publish, changes, type Notice } from '../../realtime/events';
import { before, queueOrder } from './queuePolicy';
import { notify, messages } from './notices';
export const extensions = Router();
const patient = roles('PATIENT'),
  desk = roles('DOCTOR', 'RECEPTIONIST', 'QUEUE_MANAGER');
const active = ['WAITING', 'CALLED', 'IN_CONSULTATION'] as const;
extensions.get(
  '/me/dependents',
  authenticated,
  patient,
  validate(),
  async (_req, res) =>
    res.json(
      await db.dependent.findMany({
        where: { ownerId: res.locals.user.id },
        select: { id: true, alias: true },
      }),
    ),
);
extensions.post(
  '/me/dependents',
  authenticated,
  patient,
  limit(12),
  validate(
    z
      .object({
        alias: z
          .string()
          .trim()
          .min(1)
          .max(30)
          .regex(/^[\p{L}\p{M} -]+$/u),
      })
      .strict(),
  ),
  async (_req, res) =>
    res
      .status(201)
      .json(
        await db.dependent.create({
          data: {
            ownerId: res.locals.user.id,
            alias: res.locals.input.body.alias,
          },
          select: { id: true, alias: true },
        }),
      ),
);
extensions.get(
  '/me/notifications',
  authenticated,
  patient,
  validate(),
  async (_req, res) =>
    res.json(
      await db.notice.findMany({
        where: { token: { patientId: res.locals.user.id } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, kind: true, createdAt: true },
      }),
    ),
);
extensions.post(
  '/tokens/:id/feedback',
  authenticated,
  patient,
  validate(
    z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().max(60).pipe(z.enum(comments)).optional(),
      })
      .strict(),
    idParam,
  ),
  async (_req, res) => {
    const changed = await db.opToken.updateMany({
      where: {
        id: res.locals.input.params.id,
        patientId: res.locals.user.id,
        status: 'COMPLETED',
        rating: null,
      },
      data: res.locals.input.body,
    });
    if (!changed.count) throw missing();
    res.json({ saved: true });
  },
);
const operations = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request') }).strict(),
  z.object({ action: z.literal('approve') }).strict(),
  z.object({ action: z.literal('reject') }).strict(),
  z.object({ action: z.literal('arrival') }).strict(),
  z.object({ action: z.literal('note'), note: z.enum(notes) }).strict(),
  z.object({ action: z.literal('assistance'), enabled: z.boolean() }).strict(),
]);
extensions.post(
  '/tokens/:id/operations',
  authenticated,
  validate(operations, idParam),
  (req, res, next) => {
    const { action } = res.locals.input.body;
    return (
      action === 'request'
        ? patient
        : action === 'arrival' || action === 'note'
          ? roles('RECEPTIONIST')
          : action === 'assistance'
            ? roles('RECEPTIONIST', 'QUEUE_MANAGER', 'ADMIN')
            : desk
    )(req, res, next);
  },
  async (_req, res) => {
    const actor = res.locals.user,
      id = res.locals.input.params.id,
      op = operations.parse(res.locals.input.body);
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${id}::uuid FOR UPDATE`;
      const t = await tx.opToken.findFirst({
        where: { id, ...scope(actor) },
        include: { department: true },
      });
      if (!t) throw missing();
      if (
        t.serviceDate.toISOString().slice(0, 10) !== today() ||
        !active.some((s) => s === t.status)
      )
        throw conflict();
      if (op.action === 'request') {
        if (
          t.hold ||
          t.status === 'IN_CONSULTATION' ||
          (t.status === 'WAITING' &&
            (await tx.opToken.count({
              where: {
                departmentId: t.departmentId,
                serviceDate: t.serviceDate,
                status: 'WAITING',
                ...before(t),
              },
            })) > 1)
        )
          throw conflict();
      }
      if (
        ['approve', 'reject'].includes(op.action) &&
        (t.hold !== 'PENDING' || t.status === 'IN_CONSULTATION')
      )
        throw conflict();
      if (
        (op.action === 'arrival' && t.arrived) ||
        (op.action === 'assistance' && !t.department.supportEnabled)
      )
        throw conflict();
      const data =
        op.action === 'request'
          ? { hold: 'PENDING' }
          : op.action === 'approve'
            ? { hold: 'APPROVED', holdUntil: new Date(Date.now() + 600000) }
            : op.action === 'reject'
              ? { hold: 'REJECTED' }
              : op.action === 'arrival'
                ? { arrived: true }
                : op.action === 'note'
                  ? { note: op.note }
                  : { assistance: op.enabled };
      const events = {
        request: 'HOLD_REQUESTED',
        approve: 'HOLD_APPROVED',
        reject: 'HOLD_REJECTED',
        arrival: 'PATIENT_ARRIVED',
        note: 'OPERATIONS_UPDATED',
        assistance: 'OPERATIONS_UPDATED',
      } as const;
      const updated = await tx.opToken.update({ where: { id }, data });
      await append(
        tx,
        updated,
        t.department.publicRef,
        actor.id,
        events[op.action],
        t.status,
      );
      return summary(updated);
    });
    publish(result);
    res.json(result);
  },
);
const bulletin = z.enum(announcements).nullable();
extensions.patch(
  '/departments/:id/control',
  authenticated,
  roles('DOCTOR', 'ADMIN', 'QUEUE_MANAGER'),
  validate(
    z
      .object({
        paused: z.boolean().optional(),
        bulletin: bulletin.optional(),
        closedDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
        holidays: z.array(z.string().date()).max(365).optional(),
        supportEnabled: z.boolean().optional(),
      })
      .strict(),
    idParam,
  ),
  (req, res, next) => {
    const b = res.locals.input.body;
    if (b.closedDays || b.holidays || b.supportEnabled !== undefined)
      return roles('ADMIN', 'QUEUE_MANAGER')(req, res, next);
    next();
  },
  async (_req, res) => {
    const d = await departmentFor(res.locals.user, res.locals.input.params.id),
      data = res.locals.input.body;
    const rows = await db.$transaction(
      async (tx) => {
        await tx.department.update({ where: { id: d.id }, data });
        await tx.adminAuditLog.create({
          data: {
            actorId: res.locals.user.id,
            targetType: 'department',
            targetId: d.id,
            action: 'QUEUE_CONTROL',
            details: { settings: Object.keys(data) },
          },
        });
        const waiting = await tx.opToken.findMany({
          where: {
            departmentId: d.id,
            serviceDate: new Date(today()),
            status: 'WAITING',
          },
          select: { id: true },
        });
        if (data.bulletin?.startsWith('Delay:'))
          for (const row of waiting) await notify(tx, row.id, messages[2]);
        return waiting;
      },
      { timeout: 30000 },
    );
    for (const row of rows.length ? rows : [{ id: '' }])
      publish({ departmentId: d.id, id: row.id, serviceDate: today() });
    res.json({ saved: true });
  },
);
extensions.get(
  '/departments/:id/report.csv',
  authenticated,
  roles('QUEUE_MANAGER', 'ADMIN'),
  validate(
    undefined,
    idParam,
    z.object({ date: z.string().date().optional() }).strict(),
  ),
  async (_req, res) => {
    const d = await departmentFor(res.locals.user, res.locals.input.params.id),
      date = res.locals.input.query.date ?? today();
    const counts = await db.opToken.groupBy({
      by: ['status'],
      where: { departmentId: d.id, serviceDate: new Date(date) },
      _count: true,
    });
    res
      .attachment(`queue-${date}.csv`)
      .type('text/csv')
      .send(
        [
          'date,status,count',
          ...statuses.map(
            (s) =>
              `${date},${s},${counts.find((c) => c.status === s)?._count ?? 0}`,
          ),
        ].join('\r\n'),
      );
  },
);
extensions.get(
  '/departments/:id/poster',
  authenticated,
  roles('RECEPTIONIST', 'QUEUE_MANAGER', 'ADMIN'),
  validate(undefined, idParam),
  async (_req, res) => {
    const d = await departmentFor(res.locals.user, res.locals.input.params.id);
    const url = new URL(`/check-in/${d.publicRef}`, process.env.QR_BASE_URL)
      .href;
    res.json({ url, qr: await QRCode.toDataURL(url, { width: 420 }) });
  },
);
extensions.get(
  '/check-in/:id',
  limit(60),
  validate(undefined, idParam),
  async (_req, res) => {
    const d = await db.department.findFirst({
      where: {
        publicRef: res.locals.input.params.id,
        isActive: true,
        hospital: { isActive: true },
      },
      select: { id: true, hospitalId: true, name: true },
    });
    if (!d) throw missing();
    res.json(d);
  },
);
extensions.get(
  '/display/:id',
  limit(120),
  validate(undefined, idParam),
  async (_req, res) => {
    const d = await db.department.findFirst({
      where: {
        id: res.locals.input.params.id,
        isActive: true,
        hospital: { isActive: true },
      },
      select: { paused: true, bulletin: true, id: true },
    });
    if (!d) throw missing();
    const where = { departmentId: d.id, serviceDate: new Date(today()) },
      select = { tokenNumber: true };
    const serving = await db.opToken.findFirst({
      where: { ...where, status: { in: ['CALLED', 'IN_CONSULTATION'] } },
      orderBy: { sequence: 'desc' },
      select,
    });
    const next = await db.opToken.findMany({
      where: { ...where, status: 'WAITING' },
      orderBy: queueOrder,
      take: 5,
      select,
    });
    res.json({
      serving: serving?.tokenNumber ?? null,
      next: next.map((t) => t.tokenNumber),
      paused: d.paused,
      bulletin: bulletin.parse(d.bulletin),
    });
  },
);
extensions.get(
  '/display/:id/stream',
  limit(20),
  validate(undefined, idParam),
  async (req, res) => {
    const id = res.locals.input.params.id;
    if (
      !(await db.department.count({
        where: { id, isActive: true, hospital: { isActive: true } },
      }))
    )
      throw missing();
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
    });
    res.flushHeaders();
    const invalidate = (n: Notice) => {
      if (n.departmentId === id) res.write('data: refresh\n\n');
    };
    changes.on('change', invalidate);
    const timer = setInterval(() => res.write(': keepalive\n\n'), 25000);
    req.on('close', () => {
      clearInterval(timer);
      changes.off('change', invalidate);
    });
  },
);
extensions.get(
  '/receipts/:id',
  limit(20),
  validate(undefined, idParam),
  async (_req, res) => {
    const t = await db.opToken.findFirst({
      where: { receipt: res.locals.input.params.id, status: 'COMPLETED' },
      select: {
        publicRef: true,
        hospitalId: true,
        events: {
          where: { eventType: { not: 'ORDER_ADJUSTED' } },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            eventType: true,
            eventHash: true,
            createdAt: true,
          },
        },
      },
    });
    if (!t) throw missing();
    const events = [];
    for (const { id, ...event } of t.events) {
      const { proofValid, verdict } = await verify(id, t.hospitalId);
      events.push({ ...event, proofValid, verdict });
    }
    res
      .set('Cache-Control', 'no-store')
      .json({ tokenRef: t.publicRef, events });
  },
);
