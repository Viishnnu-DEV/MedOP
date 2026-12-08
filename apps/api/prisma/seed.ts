import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import type { Role } from '@medichain/shared';
import argon2 from 'argon2';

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
          hospitalId: role === 'PATIENT' ? null : hospitalId,
        },
      });
      if (role === 'DOCTOR')
        await tx.doctorAssignment.upsert({
          where: { userId_departmentId: { userId: user.id, departmentId } },
          update: {},
          create: { userId: user.id, departmentId },
        });
    }
  });
}
seed()
  .catch(() => {
    process.stderr.write('Synthetic seed failed.\n');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
