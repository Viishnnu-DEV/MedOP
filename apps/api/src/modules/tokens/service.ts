import { Prisma, type OpToken } from '@prisma/client';
import { z } from 'zod';
import argon2 from 'argon2';
import { db } from '../../db';
import { HttpError } from '../../middleware/http';
import { missing } from '../hospitals/router';
import { append } from '../audit/append';
import { reference, qrHash, qrCard } from '../../lib/qr';
import type { Role } from '@medichain/shared';
import { notifyNext } from '../queue/notices';
export type Actor = { id: string; role: Role; hospitalId: string | null };
export const issueInput = z
  .object({
    departmentId: z.string().uuid(),
    hospitalId: z.string().uuid(),
    serviceDate: z.string().date().optional(),
    patientId: z.string().uuid().optional(),
    dependentId: z.string().uuid().optional(),
    walkIn: z
      .object({
        displayName: z.string().trim().min(1).max(100),
        email: z.string().email().toLowerCase(),
        password: z.string().min(10).max(128),
      })
      .strict()
      .optional(),
  })
  .strict();
export const today = () => new Date().toISOString().slice(0, 10);
export const conflict = () =>
  new HttpError(
    409,
    'QUEUE_CONFLICT',
    'Queue rules do not permit this operation.',
  );
export const forbidden = () =>
  new HttpError(403, 'FORBIDDEN', 'Permission denied.');
export const summary = (t: OpToken) => ({
  id: t.id,
  tokenNumber: t.tokenNumber,
  sequence: t.sequence,
  hospitalId: t.hospitalId,
  departmentId: t.departmentId,
  serviceDate: t.serviceDate.toISOString().slice(0, 10),
  status: t.status,
  updatedAt: t.updatedAt,
});
export function scope(actor: Actor): Prisma.OpTokenWhereInput {
  if (actor.role === 'PATIENT') return { patientId: actor.id };
  if (
    !['DOCTOR', 'QUEUE_MANAGER', 'RECEPTIONIST', 'ADMIN'].includes(
      actor.role,
    ) ||
    !actor.hospitalId
  )
    throw forbidden();
  return {
    hospitalId: actor.hospitalId,
    ...(actor.role === 'DOCTOR'
      ? { department: { assignments: { some: { userId: actor.id } } } }
      : {}),
  };
}
export async function issue(
  actor: Actor,
  input: z.infer<typeof issueInput>,
  guest?: {
    email: string;
    passwordHash: string;
    initialize: (tx: Prisma.TransactionClient, token: OpToken) => Promise<void>;
  },
) {
  if (input.dependentId && actor.role !== 'PATIENT') throw forbidden();
  if (
    actor.role === 'PATIENT'
      ? input.patientId || input.walkIn
      : actor.role !== 'RECEPTIONIST' || actor.hospitalId !== input.hospitalId
  )
    throw forbidden();
  if (actor.role === 'RECEPTIONIST' && !!input.patientId === !!input.walkIn)
    throw new HttpError(400, 'INVALID_INPUT', 'Select one patient.');
  const date = today();
  if (input.serviceDate && input.serviceDate !== date) throw conflict();
  const serviceDate = new Date(date),
    qrExpiresAt = new Date(+serviceDate + 86400000 - 1);
  const raw = reference();
  const passwordHash = input.walkIn
    ? await argon2.hash(input.walkIn.password, { type: argon2.argon2id })
    : undefined;
  for (let attempt = 0; ; attempt++)
    try {
      const token = await db.$transaction(
        async (tx) => {
          const d = await tx.department.findFirst({
            where: {
              id: input.departmentId,
              hospitalId: input.hospitalId,
              isActive: true,
              hospital: { isActive: true },
            },
          });
          if (!d) throw missing();
          if (
            input.dependentId &&
            !(await tx.dependent.findFirst({
              where: { id: input.dependentId, ownerId: actor.id },
            }))
          )
            throw missing();
          const now = new Date(),
            hours = d.serviceHours as Record<string, [string, string]>,
            window = hours[now.getUTCDay()],
            clock = now.toISOString().slice(11, 16);
          if (
            !d.tokenIssuanceOpen ||
            d.holidays.includes(date) ||
            d.closedDays.includes(now.getUTCDay()) ||
            (Object.keys(hours).length &&
              (!window || clock < window[0] || clock >= window[1]))
          )
            throw conflict();
          const patient = guest
            ? await tx.user.create({
                data: {
                  id: actor.id,
                  displayName: 'Guest',
                  email: guest.email,
                  passwordHash: guest.passwordHash,
                },
              })
            : input.walkIn && passwordHash
              ? await tx.user.create({
                  data: {
                    email: input.walkIn.email,
                    displayName: input.walkIn.displayName,
                    passwordHash,
                  },
                })
              : await tx.user.findFirst({
                  where: {
                    id: input.patientId ?? actor.id,
                    ...(actor.role === 'RECEPTIONIST'
                      ? {
                          patientNumbers: {
                            some: { hospitalId: d.hospitalId },
                          },
                        }
                      : {}),
                    role: 'PATIENT',
                    isActive: true,
                  },
                });
          if (!patient) throw missing();
          if (!input.dependentId && !guest)
            await tx.$executeRaw`INSERT INTO hospital_patients(hospital_id,patient_id)
              VALUES (${d.hospitalId}::uuid,${patient.id}::uuid)
              ON CONFLICT (hospital_id, patient_id) DO NOTHING`;
          await tx.$executeRaw`INSERT INTO department_counters (department_id,service_date,last_number) VALUES (${d.id}::uuid,${serviceDate}::date,0) ON CONFLICT DO NOTHING`;
          const [counter] = await tx.$queryRaw<
            { last_number: number }[]
          >`UPDATE department_counters SET last_number=last_number+1 WHERE department_id=${d.id}::uuid AND service_date=${serviceDate}::date RETURNING last_number`;
          const sequence = counter!.last_number;
          if (d.maxTokensPerDay !== null && sequence > d.maxTokensPerDay)
            throw conflict();
          const ahead = await tx.opToken.count({
            where: {
              departmentId: d.id,
              serviceDate,
              status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
            },
          });
          const t = await tx.opToken.create({
            data: {
              dependentId: input.dependentId,
              estimate: ahead * d.avgConsultMinutes,
              sequence,
              tokenNumber: `${d.code}-${String(sequence).padStart(3, '0')}`,
              patientId: patient.id,
              departmentId: d.id,
              hospitalId: d.hospitalId,
              serviceDate,
              qrReferenceHash: qrHash(raw),
              qrExpiresAt,
            },
          });
          if (guest) await guest.initialize(tx, t);
          await append(tx, t, d.publicRef, actor.id, 'TOKEN_ISSUED', null);
          if (!ahead) await notifyNext(tx, t);
          return t;
        },
        { maxWait: 60000, timeout: 15000 },
      );
      return { ...summary(token), ...(await qrCard(raw)) };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        if (!attempt) continue;
        throw conflict();
      }
      throw e;
    }
}
