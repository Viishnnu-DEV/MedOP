import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import type { Prisma } from '@prisma/client';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate, HttpError } from '../../middleware/http';
import { idParam, missing } from '../hospitals/router';
export const admin = Router();
admin.use(authenticated);
admin.get('/proof-summary', roles('ADMIN'), validate(), async (_req, res) => {
  const hospitalId = res.locals.user.hospitalId;
  if (!hospitalId) throw missing();
  const where = {
    OR: [
      { document: { token: { hospitalId } } },
      { entry: { token: { hospitalId } } },
    ],
  };
  const [total, confirmed, failed] = await db.$transaction(
    [
      db.privateCommitment.count({ where }),
      db.privateCommitment.count({
        where: { ...where, proof: { anchor: { status: 'CONFIRMED' } } },
      }),
      db.privateCommitment.count({
        where: { ...where, proof: { anchor: { status: 'FAILED' } } },
      }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  res.json({ confirmed, failed, pending: total - confirmed - failed });
});
admin.get('/insights', roles('ADMIN'), validate(), async (_req, res) => {
  const rows =
    await db.$queryRaw`SELECT to_char(service_date,'YYYY-MM-DD') AS day,
  extract(hour from t.created_at AT TIME ZONE 'UTC')::int AS hour,count(*)::int AS load,
  avg(extract(epoch from (c.called-t.created_at))/60)::float8 AS wait,
  count(c.called)::int AS called,
  count(t.estimate) FILTER (WHERE c.called IS NOT NULL)::int AS paired,
  avg(extract(epoch from (c.called-t.created_at))/60) FILTER (WHERE t.estimate IS NOT NULL)::float8 AS observed,
  avg(t.estimate) FILTER (WHERE c.called IS NOT NULL)::float8 AS predicted,
  avg(abs(t.estimate-extract(epoch from (c.called-t.created_at))/60))::float8 AS error,
  avg(t.rating)::float8 AS rating,count(t.rating)::int AS responses,
  count(*) FILTER (WHERE status='NO_SHOW')::int AS missed
  FROM op_tokens t LEFT JOIN LATERAL (SELECT min(created_at) AS called FROM queue_events WHERE token_id=t.id AND event_type='TOKEN_CALLED') c ON true
  WHERE t.hospital_id=${res.locals.user.hospitalId}::uuid AND service_date >= (now() AT TIME ZONE 'UTC')::date-29
  GROUP BY 1,2 ORDER BY 1,2`;
  res.json(rows);
});
admin.get('/analytics', roles('ADMIN'), validate(), async (_req, res) => {
  const rows = await db.$queryRaw<
    {
      day: string;
      tokens: number;
      noShowPercent: number;
      avgConsultMinutes: number | null;
    }[]
  >`
    SELECT to_char(t.service_date,'YYYY-MM-DD') AS day,count(*)::int AS tokens,
      (100.0*count(*) FILTER (WHERE t.status='NO_SHOW')/count(*))::float8 AS "noShowPercent",
      avg(extract(epoch from (dur.finished-dur.started))/60)::float8 AS "avgConsultMinutes"
    FROM op_tokens t
    LEFT JOIN LATERAL (SELECT max(created_at) FILTER(WHERE event_type='CONSULTATION_STARTED') AS started,
      max(created_at) FILTER(WHERE event_type='CONSULTATION_COMPLETED') AS finished FROM queue_events WHERE token_id=t.id) dur ON true
    WHERE t.hospital_id=${res.locals.user.hospitalId}::uuid
    GROUP BY t.service_date ORDER BY t.service_date DESC LIMIT 30`;
  res.json(rows);
});
const text = z.string().trim().min(1).max(160);
const h = z
  .object({ name: text, address: text, isActive: z.boolean().optional() })
  .strict();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.record(
  z.enum(['0', '1', '2', '3', '4', '5', '6']),
  z.tuple([clock, clock]).refine(([start, end]) => start < end),
);
const d = z
  .object({
    name: text,
    code: z.string().regex(/^[A-Z]{2,8}$/),
    serviceHours: hours.optional(),
    avgConsultMinutes: z.number().int().min(1).max(480).optional(),
    maxTokensPerDay: z.number().int().positive().nullable().optional(),
    tokenIssuanceOpen: z.boolean().optional(),
    isActive: z.boolean().optional(),
    allowRequeue: z.boolean().optional(),
  })
  .strict();
const s = z
  .object({
    displayName: text,
    email: z.string().email().max(254).toLowerCase(),
    password: z.string().min(10).max(128),
    role: z.enum([
      'RECEPTIONIST',
      'DOCTOR',
      'NURSE',
      'QUEUE_MANAGER',
      'ADMIN',
      'AUDITOR',
    ]),
    isActive: z.boolean().optional(),
    departmentIds: z.array(z.string().uuid()).max(100).optional(),
  })
  .strict();
const sf = {
  id: true,
  role: true,
  isActive: true,
  displayName: true,
  assignments: { select: { departmentId: true } },
  nurseAssignments: { select: { departmentId: true } },
} as const;
const audit = (
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
) =>
  tx.adminAuditLog.create({ data: { actorId, action, targetType, targetId } });
admin.use('/hospitals', roles('ADMIN'));
admin.use('/departments', roles('ADMIN', 'QUEUE_MANAGER'));
admin.use('/staff', roles('ADMIN'));
for (const kind of ['hospitals', 'departments', 'staff'] as const) {
  const staff = kind === 'staff',
    hospital = kind === 'hospitals';
  const schema = hospital ? h : staff ? s : d;
  for (const single of [false, true]) {
    admin.get(
      `/${kind}${single ? '/:id' : ''}`,
      validate(undefined, single ? idParam : undefined),
      async (_req, res) => {
        const { hospitalId } = res.locals.user;
        const id = single ? res.locals.input.params.id : undefined;
        const result = hospital
          ? await db.hospital.findMany({
              where: { id: hospitalId, ...(single ? { AND: { id } } : {}) },
            })
          : staff
            ? await db.user.findMany({
                where: { hospitalId, id, role: { not: 'PATIENT' } },
                select: sf,
              })
            : await db.department.findMany({ where: { hospitalId, id } });
        if (single && !result.length) throw missing();
        res.json(single ? result[0] : result);
      },
    );
  }
  for (const method of ['post', 'patch', 'delete'] as const) {
    const creating = method === 'post';
    admin[method](
      `/${kind}${creating ? '' : '/:id'}`,
      validate(
        method === 'delete' ? undefined : creating ? schema : schema.partial(),
        creating ? undefined : idParam,
      ),
      async (_req, res) => {
        const { id: actorId, hospitalId } = res.locals.user;
        if (!hospitalId) throw missing();
        const id = res.locals.input.params.id;
        const data =
          method === 'delete' ? { isActive: false } : res.locals.input.body;
        const item = await db.$transaction(async (tx) => {
          let result;
          if (hospital) {
            if (!creating && id !== hospitalId) throw missing();
            result = creating
              ? await tx.hospital.create({ data })
              : await tx.hospital.update({ where: { id }, data });
          } else if (!staff) {
            if (
              !creating &&
              !(await tx.department.findFirst({ where: { id, hospitalId } }))
            )
              throw missing();
            result = creating
              ? await tx.department.create({ data: { ...data, hospitalId } })
              : await tx.department.update({ where: { id, hospitalId }, data });
          } else {
            const current = creating
              ? null
              : await tx.user.findFirst({
                  where: { id, hospitalId, role: { not: 'PATIENT' } },
                });
            if (!creating && !current) throw missing();
            const { password, departmentIds, ...fields } = data;
            if (password)
              fields.passwordHash = await argon2.hash(password, {
                type: argon2.argon2id,
              });
            result = creating
              ? await tx.user.create({
                  data: { ...fields, hospitalId },
                  select: sf,
                })
              : await tx.user.update({
                  where: { id, hospitalId },
                  data: fields,
                  select: sf,
                });
            if (
              departmentIds ||
              result.role !== current?.role ||
              !result.isActive
            ) {
              const ids: string[] = departmentIds ?? [];
              if (
                (ids.length &&
                  (!result.isActive ||
                    !['NURSE', 'DOCTOR'].includes(result.role))) ||
                ids.length !==
                  (await tx.department.count({
                    where: { id: { in: ids }, hospitalId, isActive: true },
                  }))
              )
                throw new HttpError(
                  400,
                  'INVALID_ASSIGNMENT',
                  'Invalid department assignment.',
                );
              await tx.doctorAssignment.deleteMany({
                where: { userId: result.id },
              });
              const userId = result.id;
              await tx.nurseAssignment.deleteMany({ where: { userId } });
              const links = ids.map((departmentId) => ({
                departmentId,
                userId,
              }));
              if (result.role === 'NURSE')
                await tx.nurseAssignment.createMany({ data: links });
              if (result.role === 'DOCTOR')
                await tx.doctorAssignment.createMany({ data: links });
              result = await tx.user.findUniqueOrThrow({
                where: { id: result.id },
                select: sf,
              });
            }
          }
          await audit(tx, actorId, method, kind, result.id);
          return result;
        });
        res.status(creating ? 201 : 200).json(item);
      },
    );
  }
}
