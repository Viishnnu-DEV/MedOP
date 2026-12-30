import { expect, it } from 'vitest';
import { eventTypes } from '@medichain/shared';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { qrUrl } from '../src/lib/qr';
import {
  canonical,
  eventHash,
  type CanonicalEvent,
} from '../src/lib/canonical';

it('hashes only the versioned public fields and puts only an opaque reference in the QR', () => {
  const e = {
    eventId: '00000000-0000-4000-8000-000000000001',
    eventType: 'TOKEN_CALLED',
    tokenRef: '00000000-0000-4000-8000-000000000002',
    deptRef: '00000000-0000-4000-8000-000000000003',
    oldStatus: 'WAITING',
    newStatus: 'CALLED',
    occurredAt: new Date('2026-12-08T10:00:00.000Z'),
  } satisfies CanonicalEvent;
  const injected = {
    ...e,
    reason: 'private',
    email: 'private',
    patientId: 'private',
    diagnosis: 'private',
    actorId: 'private',
    phone: 'private',
    name: 'private',
  };
  expect(canonical(injected)).not.toContain('private');
  expect(
    eventHash({ ...e, eventType: 'ORDER_ADJUSTED', newStatus: 'WAITING' }),
  ).toBe('0xdcc921b16cd6da9cec5eb8ba99068cc10129b8f04f8022171916b8ff6918b992');
  for (const eventType of eventTypes)
    expect(canonical({ ...injected, eventType })).not.toContain('private');
  expect(
    eventHash({ ...e, eventType: 'HOLD_REQUESTED', newStatus: 'WAITING' }),
  ).toBe('0x37da688ca39189de7d3dd80a19ecdaa33bdc9c9025e193283204253e8c319750');
  expect(eventHash(injected)).toBe(
    '0x90adf51bd64844b03cef76dae7ba5e7d2d138fdd62b95cd75fc4990f1283851f',
  );
  expect(qrUrl('x'.repeat(43))).toBe(
    `${process.env.QR_BASE_URL}/v/${'x'.repeat(43)}`,
  );
});
it('issues fifty sequential tokens through concurrent HTTP requests and enforces ownership and QR validity', async () => {
  // Other suites legitimately issue GM tickets. Give this concurrency test
  // its own counter with the same initial value as the demo department.
  const { hospitalId } = await db.department.findFirstOrThrow({
    where: { code: 'GM' },
  });
  const d = await db.department.create({
    data: { hospitalId, code: 'LOAD', name: 'Concurrency fixture' },
  });
  await db.departmentCounter.create({
    data: { departmentId: d.id, serviceDate: new Date(), lastNumber: 13 },
  });
  const users = await db.user.createManyAndReturn({
    data: Array.from({ length: 50 }, (_, i) => ({
      displayName: 'Fixture',
      email: `load-${i}@demo.test`,
      passwordHash: 'disabled',
    })),
  });
  const sessions: Awaited<ReturnType<typeof auth.issue>>[] = [];
  for (const u of users) sessions.push(await auth.issue(u.id));
  const hdr = (i: number) => ({
    'X-MediChain-Request': '1',
    Cookie: `access=${sessions[i]!.access}`,
  });
  const issued = await Promise.all(
    sessions.map((_, i) =>
      request(app)
        .post('/api/tokens')
        .set(hdr(i))
        .send({ hospitalId: d.hospitalId, departmentId: d.id })
        .expect(201),
    ),
  );
  expect(issued.map((r) => r.body.sequence).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 50 }, (_, i) => 14 + i),
  );
  expect(
    await db.queueEvent.count({ where: { token: { departmentId: d.id } } }),
  ).toBe(50);
  const token = issued[0]!.body;
  await request(app).get(`/api/tokens/${token.id}`).set(hdr(1)).expect(404);
  await request(app)
    .post('/api/tokens')
    .set(hdr(0))
    .send({ hospitalId: d.hospitalId, departmentId: d.id })
    .expect(409);
  const reception = request.agent(app);
  await reception
    .post('/api/auth/login')
    .set('X-MediChain-Request', '1')
    .send({ identifier: 'reception@demo.test', password: 'Demo@12345' })
    .expect(200);
  const verify = (reference: string) =>
    reception
      .post('/api/tokens/verify')
      .set('X-MediChain-Request', '1')
      .send({ reference });
  const {
    body: { hospitalNumber },
  } = await request(app).get(`/api/tokens/${token.id}`).set(hdr(0)).expect(200);
  expect(hospitalNumber).toMatch(/^OP-[0-9A-F]{12}$/);
  const lookup = (identifier: string) =>
    reception
      .post('/api/patients/lookup')
      .set('X-MediChain-Request', '1')
      .send({ identifier });
  expect((await lookup(hospitalNumber.toLowerCase()).expect(200)).body).toEqual(
    { id: users[0]!.id },
  );
  const other = await db.hospital.create({
    data: { name: 'Another facility', address: 'Fixture' },
  });
  const foreign = await db.hospitalPatient.create({
    data: { patientId: users[0]!.id, hospitalId: other.id },
  });
  await lookup(foreign.number).expect(404);
  await lookup('load-0@demo.test').expect(200);
  const outside = await db.user.create({
    data: {
      email: 'outside@demo.test',
      displayName: 'Fixture',
      passwordHash: 'disabled',
      patientNumbers: { create: { hospitalId: other.id } },
    },
  });
  await lookup(outside.email!).expect(404);
  await reception
    .post('/api/tokens')
    .set('X-MediChain-Request', '1')
    .send({
      hospitalId: d.hospitalId,
      departmentId: d.id,
      patientId: outside.id,
    })
    .expect(404);
  expect((await verify(token.reference).expect(200)).text).not.toContain(
    hospitalNumber,
  );
  const rotated = await request(app)
    .post(`/api/tokens/${token.id}/qr/regenerate`)
    .set(hdr(0))
    .expect(200);
  await verify(token.reference).expect(404);
  await db.opToken.update({
    where: { id: token.id },
    data: { qrExpiresAt: new Date(0) },
  });
  await verify(rotated.body.reference).expect(409);
}, 90000);
