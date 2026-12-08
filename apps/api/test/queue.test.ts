import { expect, it } from 'vitest';
import request from 'supertest';
import { db } from '../src/db';
import { app } from '../src/app';
import { auth } from '../src/modules/auth/service';
import { transition } from '../src/lib/stateMachine';
import { wait } from '../src/lib/wait';
it('enforces policy and reasons on reversions and leaves final states closed', () => {
  expect(() =>
    transition('NO_SHOW', 'WAITING', 'DOCTOR', false, 'Returned'),
  ).toThrow();
  expect(transition('NO_SHOW', 'WAITING', 'DOCTOR', true, 'Returned')).toBe(
    'TOKEN_REQUEUED',
  );
  expect(() => transition('CALLED', 'WAITING', 'DOCTOR', true)).toThrow();
  expect(() =>
    transition('COMPLETED', 'WAITING', 'QUEUE_MANAGER', true, 'Correction'),
  ).toThrow();
  expect(wait(0, [], 10).range).toBeNull();
  expect(wait(2, [10, 10, 10, 10, 10], 5)).toEqual({
    ahead: 2,
    range: { min: 15, max: 30 },
    confidence: 'medium',
  });
});
it('locks different waiting tokens for two doctors and records valid changes only', async () => {
  const d = await db.department.findFirstOrThrow({ where: { code: 'PED' } });
  const headers = async (id: string) => ({
    Cookie: `access=${(await auth.issue(id)).access}`,
    'X-MediChain-Request': '1',
  });
  const doctors = await Promise.all(
    ['one', 'two'].map(async (name) => {
      const u = await db.user.create({
        data: {
          role: 'DOCTOR',
          email: `dr-${name}@demo.test`,
          hospitalId: d.hospitalId,
          displayName: 'Fixture',
          passwordHash: 'disabled',
          assignments: { create: { departmentId: d.id } },
        },
      });
      return headers(u.id);
    }),
  );
  const patients = await db.user.findMany({
    where: { email: { in: ['patient.a@demo.test', 'patient.b@demo.test'] } },
  });
  const p = await headers(patients[0]!.id);
  const issue = (hdr: Record<string, string>) =>
    request(app)
      .post('/api/tokens')
      .set(hdr)
      .send({ departmentId: d.id, hospitalId: d.hospitalId })
      .expect(201);
  const t = await issue(p);
  await issue(await headers(patients[1]!.id));
  const status = (hdr: Record<string, string>, action: string) =>
    request(app)
      .patch(`/api/tokens/${t.body.id}/status`)
      .set(hdr)
      .send({ action });
  await status(p, 'CALLED').expect(403);
  await status(doctors[0]!, 'COMPLETED').expect(409);
  const calls = await Promise.all(
    doctors.map((h) =>
      request(app)
        .post(`/api/departments/${d.id}/call-next`)
        .set(h)
        .expect(200),
    ),
  );
  expect(new Set(calls.map((c) => c.body.id)).size).toBe(2);
  await status(doctors[0]!, 'IN_CONSULTATION').expect(200);
  await status(doctors[0]!, 'COMPLETED').expect(200);
  expect(
    (
      await db.queueEvent.findMany({
        where: { tokenId: t.body.id },
        orderBy: { createdAt: 'asc' },
      })
    ).map((e) => e.eventType),
  ).toEqual([
    'TOKEN_ISSUED',
    'TOKEN_CALLED',
    'CONSULTATION_STARTED',
    'CONSULTATION_COMPLETED',
  ]);
}, 30000);
