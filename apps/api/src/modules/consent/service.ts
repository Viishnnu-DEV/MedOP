import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { id } from 'ethers';
import { z } from 'zod';
import type { ConsentRecord, Prisma } from '@prisma/client';
import {
  consentPolicy,
  consentPurposes,
  type ConsentDecision,
  type ConsentPurpose,
} from '@medichain/shared';
import { HttpError } from '../../middleware/http';
import { forbidden, today, type Actor } from '../tokens/service';
import { missing } from '../hospitals/router';

type Scope = Pick<ConsentRecord, 'patientId' | 'hospitalId' | 'dependentId'>;
type Metadata = Scope & Pick<ConsentRecord, 'revision' | 'createdAt'>;
const payload = z
  .object({
    purpose: z.enum(consentPurposes),
    granted: z.boolean(),
    policy: z.number().int().positive(),
  })
  .strict();

function key() {
  const value = process.env.CONSENT_KEY;
  if (!value || !/^[0-9a-f]{64}$/i.test(value))
    throw new HttpError(
      503,
      'KEY_UNAVAILABLE',
      'Permission storage unavailable.',
    );
  return Buffer.from(value, 'hex');
}
// Bind the encrypted decision to its private scope. These fields never enter the event projection.
function context(m: Metadata) {
  return Buffer.from(
    JSON.stringify([
      'consent-v2',
      m.patientId,
      m.hospitalId,
      m.dependentId,
      m.revision,
      m.createdAt.toISOString(),
    ]),
  );
}
export function consentHash(envelope: string, createdAt: Date) {
  return id(
    JSON.stringify({
      v: 2,
      eventType: 'CONSENT_DECISION',
      commitment: id(envelope),
      occurredAt: createdAt.toISOString(),
    }),
  );
}
function seal(m: Metadata, decision: z.infer<typeof payload>) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(context(m));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(decision)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    'base64',
  );
}
export function openDecision(row: ConsentRecord): ConsentDecision {
  if (
    row.version !== 2 ||
    consentHash(row.envelope, row.createdAt) !== row.eventHash
  )
    throw Error('Invalid permission record');
  const data = Buffer.from(row.envelope, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12));
  decipher.setAAD(context(row));
  decipher.setAuthTag(data.subarray(12, 28));
  const text = Buffer.concat([
    decipher.update(data.subarray(28)),
    decipher.final(),
  ]);
  return {
    ...payload.parse(JSON.parse(text.toString())),
    recordedAt: row.createdAt.toISOString(),
    revision: row.revision,
  };
}

// Writers and permission-dependent operations take the same lock, even for a first grant.
async function decisions(tx: Prisma.TransactionClient, scope: Scope) {
  await tx.$queryRaw`SELECT id FROM users WHERE id=${scope.patientId}::uuid FOR UPDATE`;
  return (
    await tx.consentRecord.findMany({
      where: scope,
      orderBy: { revision: 'desc' },
    })
  ).map(openDecision);
}
export function allowed(history: ConsentDecision[], purpose: ConsentPurpose) {
  const latest = history.find((d) => d.purpose === purpose);
  return latest?.policy === consentPolicy && latest.granted;
}
export async function changeConsent(
  tx: Prisma.TransactionClient,
  scope: Scope,
  decision: z.infer<typeof payload>,
  expected: number,
) {
  if (
    scope.dependentId &&
    !(await tx.dependent.findFirst({
      where: { id: scope.dependentId, ownerId: scope.patientId },
    }))
  )
    throw missing();
  const hospital = await tx.hospital.findUnique({
    where: { id: scope.hospitalId },
    select: { isActive: true },
  });
  if (!hospital || (!hospital.isActive && decision.granted)) throw missing();
  const history = await decisions(tx, scope);
  const revision = history[0]?.revision ?? 0;
  if (
    revision !== expected ||
    allowed(history, decision.purpose) === decision.granted
  )
    throw new HttpError(
      409,
      'CONSENT_CONFLICT',
      'Permissions changed. Refresh and review your choices.',
    );
  const metadata = { ...scope, revision: revision + 1, createdAt: new Date() };
  const envelope = seal(metadata, decision);
  return openDecision(
    await tx.consentRecord.create({
      data: {
        ...metadata,
        envelope,
        eventHash: consentHash(envelope, metadata.createdAt),
      },
    }),
  );
}

// Owner-only exchange includes completed visits. Staff access remains active-only.
export async function requireExchange(
  tx: Prisma.TransactionClient,
  actor: Actor,
  id: string,
) {
  if (actor.role !== 'PATIENT') throw forbidden();
  const token = await tx.opToken.findFirst({
    where: {
      id,
      patientId: actor.id,
      department: { isActive: true, hospital: { isActive: true } },
      OR: [
        { status: 'COMPLETED' },
        {
          serviceDate: new Date(today()),
          status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
        },
      ],
    },
    select: { patientId: true, dependentId: true, hospitalId: true },
  });
  if (!token) throw missing();
  const history = await decisions(tx, token);
  if (!allowed(history, 'INTAKE')) throw forbidden();
  return allowed(history, 'CARE_TEAM');
}
// Call in the SAME transaction as each protected operation. Never authorize from a cached preflight.
export async function requireConsent(
  tx: Prisma.TransactionClient,
  actor: Actor,
  tokenId: string,
  purpose: ConsentPurpose,
  requireTeam = false,
) {
  const staff = actor.role === 'NURSE' || actor.role === 'DOCTOR';
  if (actor.role !== 'PATIENT' && (!staff || !actor.hospitalId))
    throw forbidden();
  const token = await tx.opToken.findFirst({
    where: {
      id: tokenId,
      serviceDate: new Date(today()),
      status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
      ...(staff ? { hospitalId: actor.hospitalId! } : { patientId: actor.id }),
      department: {
        isActive: true,
        hospital: { isActive: true },
        ...(actor.role === 'NURSE'
          ? { nurseAssignments: { some: { userId: actor.id } } }
          : actor.role === 'DOCTOR'
            ? { assignments: { some: { userId: actor.id } } }
            : {}),
      },
    },
    select: { patientId: true, dependentId: true, hospitalId: true },
  });
  if (!token) throw missing();
  const history = await decisions(tx, token);
  if (
    !allowed(history, purpose) ||
    ((staff || requireTeam) && !allowed(history, 'CARE_TEAM')) ||
    (purpose === 'EXTRACTION' && !allowed(history, 'DOCUMENTS'))
  )
    throw forbidden();
  return {
    extractionAllowed:
      allowed(history, 'EXTRACTION') && allowed(history, 'DOCUMENTS'),
  };
}
