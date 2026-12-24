import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import type { Role } from '@medichain/shared';
import argon2 from 'argon2';
import { append } from '../src/modules/audit/append';
import { randomBytes } from 'node:crypto';

const db = new PrismaClient();
async function seed() {
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1'].includes(host)
  ) {
    throw Error('Demo seed requires a local development database.');
  }
  const hospitalId = '2e75f533-4188-4adb-b956-5bc2ac94024a';
  const passwordHash = await argon2.hash('Demo@12345', {
    type: argon2.argon2id,
  });
  await db.$transaction(async (tx) => {
    await tx.hospital.upsert({
      where: { id: hospitalId },
      update: {},
      create: {
        id: hospitalId,
        name: 'DemoCare Hospital',
        address: 'Demo Campus',
      },
    });
    for (const [code, name] of [
      ['GM', 'General Medicine'],
      ['CARD', 'Cardiology'],
      ['PED', 'Pediatrics'],
      ['ORTH', 'Orthopedics'],
    ] as const) {
      await tx.department.upsert({
        where: { hospitalId_code: { hospitalId, code } },
        update: {},
        create: { hospitalId, name, code },
      });
    }
    const { id: departmentId } = await tx.department.findUniqueOrThrow({
      where: { hospitalId_code: { hospitalId, code: 'GM' } },
    });
    const serviceDate = new Date();
    serviceDate.setUTCHours(0, 0, 0, 0);
    await tx.departmentCounter.upsert({
      where: { departmentId_serviceDate: { departmentId, serviceDate } },
      update: {},
      create: { departmentId, serviceDate, lastNumber: 13 },
    });
    const accounts: Record<string, Role> = {
      'patient.a': 'PATIENT',
      'patient.b': 'PATIENT',
      reception: 'RECEPTIONIST',
      'doctor.gm': 'DOCTOR',
      'nurse.gm': 'NURSE',
      manager: 'QUEUE_MANAGER',
      admin: 'ADMIN',
      auditor: 'AUDITOR',
    };
    for (const [alias, role] of Object.entries(accounts)) {
      const email = `${alias}@demo.test`;
      const user = await tx.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          displayName: `Demo ${alias}`,
          role,
          passwordHash,
          ...(role === 'NURSE'
            ? { nurseAssignments: { create: { departmentId } } }
            : {}),
          hospitalId: role === 'PATIENT' ? null : hospitalId,
        },
      });
      if (role === 'PATIENT' && user.role === 'PATIENT')
        await tx.hospitalPatient.createMany({
          data: [{ hospitalId, patientId: user.id }],
          skipDuplicates: true,
        });
      if (role === 'DOCTOR' && user.role === 'DOCTOR')
        await tx.doctorAssignment.upsert({
          where: { userId_departmentId: { userId: user.id, departmentId } },
          update: {},
          create: { userId: user.id, departmentId },
        });
    }
    const d = await tx.department.findUniqueOrThrow({
      where: { hospitalId_code: { hospitalId, code: 'CARD' } },
    });
    for (let i = 0; i < 6; i++) {
      const email = `sample-${i}@demo.test`;
      const user = await tx.user.upsert({
        where: { email },
        update: {},
        create: { email, displayName: `Sample ${i}`, passwordHash },
      });
      await tx.hospitalPatient.createMany({
        data: [{ hospitalId, patientId: user.id }],
        skipDuplicates: true,
      });
      if (await tx.opToken.count({ where: { patientId: user.id } })) continue;
      const date = new Date(+serviceDate - (1 + (i % 3)) * 86400000);
      const start = +date + (8 + i) * 3600000,
        seq = i + 1;
      const counter = { departmentId: d.id, serviceDate: date };
      await tx.departmentCounter.upsert({
        where: { departmentId_serviceDate: counter },
        create: { ...counter, lastNumber: seq },
        update: { lastNumber: seq },
      });
      const t = await tx.opToken.create({
        data: {
          ...counter,
          hospitalId,
          patientId: user.id,
          tokenNumber: `CARD-00${seq}`,
          sequence: seq,
          createdAt: new Date(start),
          qrReferenceHash: randomBytes(32).toString('hex'),
          qrExpiresAt: date,
          status: 'COMPLETED',
          estimate: 10,
          receipt: crypto.randomUUID(),
          rating: 3 + (i % 3),
          comment: 'Easy check-in',
        },
      });
      for (const [type, oldStatus, status, min] of [
        ['TOKEN_ISSUED', null, 'WAITING', 0],
        ['TOKEN_CALLED', 'WAITING', 'CALLED', 6 + i],
        ['CONSULTATION_STARTED', 'CALLED', 'IN_CONSULTATION', 7 + i],
        ['CONSULTATION_COMPLETED', 'IN_CONSULTATION', 'COMPLETED', 18 + i],
      ] as const)
        await append(
          tx,
          { ...t, status },
          d.publicRef,
          user.id,
          type,
          oldStatus,
          undefined,
          new Date(start + min * 60000),
        );
    }
  });
}
seed()
  .catch(() => {
    process.stderr.write('Synthetic seed failed.\n');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
