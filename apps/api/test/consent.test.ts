import { randomUUID } from 'node:crypto';
import { ZeroHash, id } from 'ethers';
import { verifyConsent } from '../src/modules/verify/service';
import { runAnchor } from '../src/blockchain/anchorWorker';
import type { Chain } from '../src/blockchain/chainClient';
import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { consentHash, openDecision } from '../src/modules/consent/service';
import { issue } from '../src/modules/tokens/service';
import { evaluate, readAnswer, timing } from '../src/modules/intake/service';

it.each(['CHEST', 'FAST_FACE', 'FAST_ARM', 'FAST_SPEECH', 'BREATH'])(
  'checks %s only on explicit yes',
  (rule) => {
    const step = [
      'CHEST',
      'FAST_FACE',
      'FAST_ARM',
      'FAST_SPEECH',
      'BREATH',
    ].indexOf(rule);
    expect(evaluate({ step, value: true })).toMatchObject({ version: 1, rule });
    expect(evaluate({ step, value: false }).rule).toBeNull();
    expect(() => evaluate({ step, value: 'yes' })).toThrow();
  },
);
it('repeats at 90-second boundaries and stops on acknowledgement', () => {
  const start = new Date(0);
  expect(timing(start, null, 89999).reminders).toBe(0);
  expect(timing(start, null, 90000).reminders).toBe(1);
  expect(timing(start, null, 180000).reminders).toBe(2);
  expect(timing(start, new Date(94000), 270000)).toEqual({
    seconds: 94,
    reminders: 0,
  });
});
it('protects intake, resumes by step and only shares alerts under current consent', async () => {
  const { user, headers: p } = await session('patient.b');
  const nurse = (await session('nurse.gm')).headers,
    doctor = (await session('doctor.gm')).headers;
  const gm = await db.department.findFirstOrThrow({ where: { code: 'GM' } });
  const dependent = await db.dependent.create({
    data: { ownerId: user.id, alias: 'Synthetic' },
  });
  const scope = { hospitalId: gm.hospitalId, dependentId: dependent.id };
  const token = await db.opToken.create({
    data: {
      ...scope,
      patientId: user.id,
      departmentId: gm.id,
      tokenNumber: 'GM-002',
      sequence: 2,
      serviceDate: new Date(),
      qrReferenceHash: randomUUID(),
      qrExpiresAt: new Date(Date.now() + 86400000),
    },
  });
  const url = `/api/intake/visits/${token.id}`;
  const grant = (purpose: string, revision: number, granted = true) =>
    request(app)
      .post('/api/consents')
      .set(p)
      .send({ ...scope, purpose, revision, granted, policy: 1 })
      .expect(201);
  const post = (step: number, value: unknown) =>
    request(app).post(url).set(p).send({ step, value });
  const alerts = (headers: typeof p) =>
    request(app).get('/api/intake/alerts').set(headers);
  await post(0, true).expect(403);
  await grant('INTAKE', 0);
  await post(0, true).expect(403);
  await grant('CARE_TEAM', 1);
  await request(app)
    .get(url)
    .set((await session('patient.a')).headers)
    .expect(404);
  await post(1, true).expect(409);
  await post(0, true).expect(201);
  expect((await request(app).get(url).set(p)).body).toMatchObject({
    warning: true,
    step: 1,
  });
  for (let i = 1; i < 5; i++) await post(i, false).expect(201);
  await post(5, 'Arms').expect(201);
  await post(6, 11).expect(400);
  await post(6, 0).expect(201);
  await post(7, 'Private synthetic example').expect(201);
  const rows = await db.intakeAnswer.findMany({ where: { tokenId: token.id } });
  expect(JSON.stringify(rows)).not.toMatch(/CHEST|Private synthetic|Arms/);
  expect(() => readAnswer({ ...rows[0]!, tokenId: randomUUID() })).toThrow();
  await alerts((await session('reception')).headers).expect(403);
  const feed = await alerts(nurse).expect(200);
  expect(feed.text).not.toMatch(/patientId|Private synthetic|envelope|tokenId/);
  expect(feed.body).toHaveLength(1);
  const ack = `/api/intake/alerts/${feed.body[0].id}/acknowledge`;
  await request(app).post(ack).set(p).expect(403);
  await request(app).post(ack).set(nurse).expect(204);
  await request(app).post(ack).set(doctor).expect(409);
  expect((await alerts(doctor)).body[0].acknowledgedAt).toBeTruthy();
  await grant('CARE_TEAM', 2, false);
  await alerts(doctor).expect(200, []);
  await post(8, 'none').expect(403);
  await request(app).post(ack).set(nurse).expect(403);
  await db.opToken.update({
    where: { id: token.id },
    data: { status: 'CANCELLED' },
  });
});

async function session(alias: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { email: `${alias}@demo.test` },
  });
  return {
    user,
    headers: {
      'X-MediChain-Request': '1',
      Cookie: `access=${(await auth.issue(user.id)).access}`,
    },
  };
}
it('keeps the v2 commitment stable and separate from queue event v1', () => {
  expect(
    consentHash('synthetic-envelope', new Date('2026-12-24T00:00:00Z')),
  ).toBe('0xc84eea96acc256a9575586eb522ec06285b2aab0a8ee498447b9b0950f3c235d');
});
it('anchors decisions made before issuance, scopes verification and recovers after chain failure', async () => {
  const { headers, user } = await session('patient.b');
  const other = (await session('patient.a')).headers;
  const hospital = await db.hospital.create({
    data: { name: 'Proof fixture', address: 'Demo' },
  });
  const scope = { hospitalId: hospital.id, dependentId: null };
  const verify = (revision: number) =>
    verifyConsent({ ...scope, patientId: user.id, revision }, chain);
  let online = false,
    root = ZeroHash,
    sends = 0;
  const chain: Chain = {
    address: 'consent-fixture',
    network: 'fixture',
    async read() {
      if (!online) throw Error('offline');
      return {
        root,
        timestamp: 42,
        transactionHash: id('transaction'),
        confirmations: 2,
      };
    },
    async submit(_batch, digest) {
      sends++;
      root = digest;
      return id('transaction');
    },
  };
  for (const revision of [0, 1, 2]) {
    await request(app)
      .post('/api/consents')
      .set(headers)
      .send({
        ...scope,
        policy: 1,
        purpose: 'INTAKE',
        revision,
        granted: revision !== 1,
      })
      .expect(201);
  }
  const lookup = (h: typeof headers) =>
    request(app)
      .post('/api/consents/verify')
      .set(h)
      .send({ ...scope, revision: 1 });
  await lookup(other).expect(404);
  const pending = await lookup(headers).expect(200);
  expect(pending.body.verdict).toBe('PENDING_ANCHOR');
  expect(pending.text).not.toMatch(
    /patientId|dependentId|hospitalId|purpose|envelope|INTAKE|granted/,
  );
  await runAnchor(chain, hospital.id);
  expect((await verify(2)).verdict).toBe('PENDING_ANCHOR');
  const anchor = await db.blockchainAnchor.findFirstOrThrow({
    where: { contractAddress: chain.address },
  });
  expect(anchor.eventCount).toBe(3);
  expect(anchor.status).toBe('FAILED');
  await db.blockchainAnchor.update({
    where: { id: anchor.id },
    data: { retryAt: new Date(0) },
  });
  online = true;
  await runAnchor(chain, hospital.id);
  await runAnchor(chain, hospital.id);
  expect(sends).toBe(1);
  for (const revision of [1, 2, 3])
    expect((await verify(revision)).verdict).toBe('VERIFIED');
  root = id('different');
  expect((await verify(1)).verdict).toBe('MISMATCH');
  online = false;
  expect((await verify(1)).verdict).toBe('CHAIN_UNAVAILABLE');
});
it('serializes decisions, protects private scopes and fails closed immediately on withdrawal', async () => {
  const { user, headers: p } = await session('patient.b'),
    other = (await session('patient.a')).headers,
    nurse = (await session('nurse.gm')).headers,
    doctor = (await session('doctor.gm')).headers,
    admin = (await session('admin')).headers;
  const gm = await db.department.findFirstOrThrow({ where: { code: 'GM' } });
  const dependent = await db.dependent.create({
    data: { ownerId: user.id, alias: 'Fixture' },
  });
  const scope = { hospitalId: gm.hospitalId, dependentId: dependent.id };
  // A fixture below the seeded counter avoids advancing the load test sequence.
  const token = await db.opToken.create({
    data: {
      ...scope,
      patientId: user.id,
      departmentId: gm.id,
      tokenNumber: 'GM-001',
      sequence: 1,
      serviceDate: new Date(),
      qrReferenceHash: randomUUID(),
      qrExpiresAt: new Date(Date.now() + 86400000),
    },
  });
  const grant = {
    ...scope,
    purpose: 'INTAKE',
    granted: true,
    policy: 1,
    revision: 0,
  };
  const write = (body: object, h = p) =>
    request(app).post('/api/consents').set(h).send(body);
  const check = (h: typeof p, purpose = 'INTAKE') =>
    request(app)
      .post('/api/consents/check')
      .set(h)
      .send({ tokenId: token.id, purpose });
  await check(p).expect(403);
  await write(grant, other).expect(404);
  await write(grant, nurse).expect(403);
  await write({ ...grant, patientId: user.id }).expect(400);
  await write({ ...grant, policy: 0 }).expect(400);
  const results = await Promise.all([write(grant), write(grant)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  await check(p).expect(204);
  await check(other).expect(404);
  await check(nurse).expect(403);
  await write({ ...grant, purpose: 'CARE_TEAM', revision: 1 }).expect(201);
  await check(nurse).expect(204);
  await check(doctor).expect(204);
  await check(admin).expect(403);
  await check(nurse, 'DOCUMENTS').expect(403);
  await write({ ...grant, revision: 2, granted: false }).expect(201);
  await check(p).expect(403);
  await check(doctor).expect(403);
  await check(nurse).expect(403);
  await write(grant).expect(409);
  const rows = await db.consentRecord.findMany({
    where: scope,
    orderBy: { revision: 'asc' },
  });
  expect(rows.map((r) => openDecision(r).granted)).toEqual([true, true, false]);
  expect(JSON.stringify(rows)).not.toMatch(/INTAKE|CARE_TEAM|granted/);
  expect(() => openDecision({ ...rows[0]!, dependentId: null })).toThrow();
  await expect(
    db.consentRecord.update({
      where: { id: rows[0]!.id },
      data: { revision: 5 },
    }),
  ).rejects.toThrow(/immutable/);
  await expect(
    db.consentRecord.delete({ where: { id: rows[0]!.id } }),
  ).rejects.toThrow(/immutable/);
  const read = await request(app).get('/api/consents').set(p).expect(200);
  expect(read.headers['cache-control']).toContain('no-store');
  expect(read.text).not.toMatch(/patientId|envelope|eventHash|@demo/);
  expect(
    (await request(app).get('/api/consents').set(other)).text,
  ).not.toContain(dependent.id);
  await request(app).get('/api/consents').set(admin).expect(403);
  expect(await db.queueEvent.count({ where: { tokenId: token.id } })).toBe(0);
});

it('allows withdrawal but prevents new grants at an inactive hospital', async () => {
  const p = (await session('patient.a')).headers;
  const hospital = await db.hospital.create({
    data: { name: 'Permission fixture', address: 'Demo' },
  });
  const choice = {
    hospitalId: hospital.id,
    purpose: 'DOCUMENTS',
    granted: true,
    policy: 1,
    revision: 0,
  };
  const write = (fields: object) =>
    request(app)
      .post('/api/consents')
      .set(p)
      .send({ ...choice, ...fields });
  await write({}).expect(201);
  await db.hospital.update({
    where: { id: hospital.id },
    data: { isActive: false },
  });
  expect((await request(app).get('/api/consents').set(p)).text).toContain(
    hospital.id,
  );
  await write({ revision: 1, granted: false }).expect(201);
  await write({ revision: 2 }).expect(404);
});

it('limits the nurse to assigned, number-only queues and revokes assignment access without a new session', async () => {
  const { headers: nurse, user } = await session('nurse.gm'),
    admin = (await session('admin')).headers;
  const d = await db.department.create({
    data: { name: 'Fixture Ward', code: 'WARD', hospitalId: user.hospitalId! },
  });
  const p = (await session('patient.b')).user;
  const t = await issue(p, { hospitalId: d.hospitalId, departmentId: d.id });
  const assign = (departmentIds: string[]) =>
    request(app)
      .patch(`/api/admin/staff/${user.id}`)
      .set(admin)
      .send({ departmentIds });
  const list = () => request(app).get(`/api/nurse/queue/${d.id}`).set(nurse);
  const gm = await db.department.findFirstOrThrow({ where: { code: 'GM' } });
  await list().expect(404);
  await assign([randomUUID()]).expect(400);
  await assign([gm.id, d.id]).expect(200);
  expect((await list().expect(200)).body).toEqual([
    { tokenNumber: 'WARD-001', status: 'WAITING', arrived: false },
  ]);
  for (const path of [
    `/tokens/${t.id}`,
    `/departments/${d.id}/queue`,
    `/departments/${d.id}/report`,
    '/audit/events',
    '/admin/staff',
  ])
    await request(app)
      .get('/api' + path)
      .set(nurse)
      .expect(403);
  await request(app)
    .post(`/api/departments/${d.id}/call-next`)
    .set(nurse)
    .expect(403);
  await assign([gm.id]).expect(200);
  await list().expect(404);
  await request(app)
    .post('/api/consents/check')
    .set(nurse)
    .send({ tokenId: t.id, purpose: 'INTAKE' })
    .expect(404);
});
