import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { afterAll, expect, it } from 'vitest';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });
const db = new PrismaClient();
afterAll(() => db.$disconnect());

it('protects history while allowing anchoring bookkeeping', async () => {
  const rollback = Error('rollback fixture');
  await expect(
    db.$transaction(async (tx) => {
      const hospital = await tx.hospital.create({
        data: { name: 'Fixture', address: 'Fixture' },
      });
      const department = await tx.department.create({
        data: { name: 'Fixture', code: 'TEST', hospitalId: hospital.id },
      });
      const patient = await tx.user.create({
        data: {
          displayName: 'Fixture',
          email: `${randomUUID()}@demo.test`,
          passwordHash: 'disabled',
        },
      });
      const token = await tx.opToken.create({
        data: {
          tokenNumber: 'TEST-001',
          sequence: 1,
          patientId: patient.id,
          hospitalId: hospital.id,
          departmentId: department.id,
          serviceDate: new Date(),
          qrExpiresAt: new Date(),
          qrReferenceHash: randomUUID(),
        },
      });
      const event = await tx.queueEvent.create({
        data: {
          tokenId: token.id,
          eventType: 'TOKEN_ISSUED',
          newStatus: 'WAITING',
          eventHash: 'fixture',
        },
      });
      await tx.queueEvent.update({
        where: { id: event.id },
        data: { leafIndex: 0 },
      });
      await tx.$executeRaw`SAVEPOINT before_update`;
      await expect(
        tx.queueEvent.update({
          where: { id: event.id },
          data: { newStatus: 'COMPLETED' },
        }),
      ).rejects.toThrow(/immutable/);
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT before_update`;
      await expect(
        tx.queueEvent.delete({ where: { id: event.id } }),
      ).rejects.toThrow(/immutable/);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
