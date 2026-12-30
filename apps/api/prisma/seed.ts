import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import type { Role } from '@medichain/shared';
import argon2 from 'argon2';
import { append } from '../src/modules/audit/append';
import { randomBytes } from 'node:crypto';
import { makeCard, saveChart } from '../src/modules/one/storage';
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const db = new PrismaClient();
async function seed() {
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  const allowRemote = process.env.ALLOW_DEMO_SEED === 'true';
  if (
    !allowRemote &&
    (process.env.NODE_ENV === 'production' ||
      !['localhost', '127.0.0.1'].includes(host))
  ) {
    throw Error(
      'Demo seed requires a local development database (or ALLOW_DEMO_SEED=true for a public demo).',
    );
  }
  const hospitalId = '2e75f533-4188-4adb-b956-5bc2ac94024a';
  const demoDoctorEmail = (
    process.env.DEMO_DOCTOR_EMAIL || 'doctor.gm@demo.test'
  )
    .trim()
    .toLowerCase();
  const demoDoctorPass = process.env.DEMO_DOCTOR_PASSWORD || 'Demo@12345';
  const passwordHash = await argon2.hash('Demo@12345', {
    type: argon2.argon2id,
  });
  const doctorHash =
    demoDoctorPass === 'Demo@12345'
      ? passwordHash
      : await argon2.hash(demoDoctorPass, { type: argon2.argon2id });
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
      const email = alias === 'doctor.gm' ? demoDoctorEmail : `${alias}@demo.test`;
      const user = await tx.user.upsert({
        where: { email },
        update: role === 'DOCTOR' ? { passwordHash: doctorHash } : {},
        create: {
          email,
          displayName: `Demo ${alias}`,
          role,
          passwordHash: role === 'DOCTOR' ? doctorHash : passwordHash,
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
    const person = {
      name: 'Demo Mira',
      year: 1994,
      age: new Date().getFullYear() - 1994,
      mobile: '0000000098',
      gender: 'female',
    };
    const sample = makeCard(person);
    const card = await tx.hospitalCard.upsert({
      where: { lookup: sample.lookup },
      create: sample,
      update: {},
    });
    if (!(await tx.verifiedRecord.count({ where: { cardId: card.id } }))) {
      const date = new Date(+serviceDate - 86400000);
      const doctor = await tx.user.findUniqueOrThrow({
        where: { email: demoDoctorEmail },
      });
      const patient = await tx.user.upsert({
        where: { email: 'returning@one.invalid' },
        create: {
          email: 'returning@one.invalid',
          displayName: 'Guest',
          passwordHash: await argon2.hash(randomBytes(32)),
        },
        update: {},
      });
      const { lastNumber: sequence } = await tx.departmentCounter.upsert({
        where: {
          departmentId_serviceDate: { departmentId, serviceDate: date },
        },
        create: { departmentId, serviceDate: date, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } },
      });
      const t = await tx.opToken.create({
        data: {
          departmentId,
          hospitalId,
          serviceDate: date,
          createdAt: date,
          patientId: patient.id,
          sequence,
          tokenNumber: `GM-${String(sequence).padStart(3, '0')}`,
          status: 'COMPLETED',
          qrExpiresAt: date,
          qrReferenceHash: randomBytes(32).toString('hex'),
        },
      });
      await saveChart(
        tx,
        t.id,
        card.id,
        doctor.id,
        {
          name: person.name,
          age: person.age,
          code: card.code,
          lang: 'en',
          alerts: [],
          submitted: true,
          notes: 'Synthetic earlier visit',
          version: 0,
          lines: [
            {
              question: 'Problem',
              key: 'problem',
              english: 'Headache',
              original: 'Headache',
              translated: false,
            },
          ],
        },
        date,
      );
    }
    if (!process.env.E2E_SCHEMA && process.env.NODE_ENV !== 'test') {
      const qr = await QRCode.toDataURL(card.code, { width: 360 });
      writeFileSync(
        resolve(__dirname, '../../../demo-card.html'),
        `<!doctype html><title>Demo MediChain card</title><main style="text-align:center;font:24px system-ui;color:#005951"><h1>MediChain ID · Demo</h1><img src="${qr}" alt="MediChain ID"><p>${card.code}</p><button onclick="print()">Print card</button></main>`,
      );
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
