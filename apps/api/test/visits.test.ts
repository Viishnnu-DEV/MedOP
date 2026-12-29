import { expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { issue } from '../src/modules/tokens/service';
import { operation } from '../src/modules/visits/record';
import { vitalFields } from '@medichain/shared';
import { runAnchor } from '../src/blockchain/anchorWorker';
import { verify } from '../src/modules/verify/service';
import { id, ZeroHash } from 'ethers';
import type { Chain } from '../src/blockchain/chainClient';

it.each(vitalFields)(
  'rejects invalid %s values',
  (key, _label, _unit, low, high) => {
    const check = (value: number) =>
      operation.safeParse({
        kind: 'vitals',
        revision: 0,
        values: { systolic: 120, diastolic: 80, [key]: value },
      }).success;
    expect(check(low - 1)).toBe(false);
    expect(check(high + 1)).toBe(false);
  },
);

it('keeps movement manual, scopes care, preserves the original record and verifies private-order audit without leaking it', async () => {
  const hospital = await db.hospital.create({
    data: { name: 'Synthetic visits', address: 'Demo' },
  });
  const hospitalId = hospital.id;
  const dept = await db.department.create({
    data: { name: 'Visit demo', code: 'VD', hospitalId },
  });
  const departmentId = dept.id;
  async function staff(
    role: 'NURSE' | 'DOCTOR' | 'QUEUE_MANAGER',
    alias: string,
  ) {
    return db.user.create({
      data: {
        role,
        hospitalId,
        displayName: 'Demo',
        email: `${alias}@demo.test`,
        passwordHash: 'disabled',
      },
    });
  }
  const nurse = await staff('NURSE', 'vdn'),
    doctor = await staff('DOCTOR', 'vdd'),
    manager = await staff('QUEUE_MANAGER', 'vdm');
  await db.doctorAssignment.create({
    data: { departmentId, userId: doctor.id },
  });
  const headers = async (user: { id: string }) => ({
    Cookie: `access=${(await auth.issue(user.id)).access}`,
    'X-MediChain-Request': '1',
  });
  const n = await headers(nurse),
    d = await headers(doctor),
    m = await headers(manager);
  const patients = await db.user.findMany({
    where: { email: { in: ['patient.a@demo.test', 'patient.b@demo.test'] } },
  });
  const first = await issue(patients[0]!, { departmentId, hospitalId });
  const second = await issue(patients[1]!, { departmentId, hospitalId });
  const p = await headers(patients[1]!);
  const base = `/api/visits/${departmentId}/${second.tokenNumber}`;
  const url = `${base}?date=${new Date().toISOString().slice(0, 10)}`;
  await request(app).get(`${base}?date=2000-01-01`).set(d).expect(404);
  const read = (h: typeof d) => request(app).get(url).set(h);
  const post = (h: typeof d, data: object) =>
    request(app).post(url).set(h).send(data);
  const decide = (revision: number, purpose: string, granted = true) =>
    request(app)
      .post('/api/consents')
      .set(p)
      .send({ hospitalId, purpose, policy: 1, revision, granted })
      .expect(201);
  await read(d).expect(403);
  await decide(0, 'INTAKE');
  await decide(1, 'CARE_TEAM');
  await read(n).expect(404);
  await db.nurseAssignment.create({ data: { departmentId, userId: nurse.id } });
  await request(app)
    .post(`/api/intake/visits/${second.id}`)
    .set(p)
    .send({ step: 0, value: true })
    .expect(201);
  const display = () =>
    request(app).get(`/api/display/${departmentId}`).expect(200);
  expect((await display()).body.next).toEqual(['VD-001', 'VD-002']);
  const move = { kind: 'move', reason: 'Fictional reason', revision: 1 };
  for (const h of [m, p]) await post(h, move).expect(403);
  await post(n, { ...move, reason: ' ' }).expect(400);
  const attempts = await Promise.all([post(n, move), post(d, move)]);
  expect(attempts.map((result) => result.status).sort()).toEqual([204, 409]);
  await post(d, move).expect(409);
  expect(
    await db.queueEvent.count({
      where: { tokenId: second.id, eventType: 'ORDER_ADJUSTED' },
    }),
  ).toBe(1);
  expect((await display()).body.next).toEqual(['VD-002', 'VD-001']);
  expect(
    (await request(app).get(`/api/tokens/${second.id}`).set(p)).body.ahead,
  ).toBe(0);
  await request(app)
    .patch(`/api/tokens/${first.id}/status`)
    .set(d)
    .send({ action: 'CALLED' })
    .expect(409);
  const vitals = {
    kind: 'vitals',
    revision: 2,
    values: {
      systolic: 120,
      diastolic: 80,
      pulse: 72,
      temperature: 36.7,
      oxygen: 98,
      respiration: 16,
      glucose: 100,
    },
  };
  await post(d, vitals).expect(403);
  await post(n, { ...vitals, values: { systolic: 80, diastolic: 120 } }).expect(
    400,
  );
  await post(n, vitals).expect(204);
  const review = { kind: 'verify', revision: 3, key: 'pulse', value: '73' };
  await post(n, review).expect(403);
  await post(d, review).expect(409);
  const called = await request(app)
    .post(`/api/departments/${departmentId}/call-next`)
    .set(d)
    .expect(200);
  expect(called.body.id).toBe(second.id);
  const status = (action: string) =>
    request(app)
      .patch(`/api/tokens/${second.id}/status`)
      .set(d)
      .send({ action })
      .expect(200);
  await status('IN_CONSULTATION');
  await post(d, { ...review, value: '500' }).expect(400);
  await post(d, { ...review, key: 'nonexistent' }).expect(409);
  await post(d, review).expect(204);
  await post(d, {
    kind: 'notes',
    revision: 4,
    assessment: 'Synthetic A',
    followUp: 'Synthetic B',
  }).expect(204);
  const chart = await read(d).expect(200);
  const signaturePath = `/api/wallet/notes/${second.id}`;
  await request(app).get(signaturePath).set(n).expect(403);
  await request(app)
    .post(signaturePath + '/challenge')
    .set(p)
    .send({ revision: 5 })
    .expect(403);
  await request(app)
    .post(signaturePath + '/challenge')
    .set(d)
    .send({ revision: 4 })
    .expect(409);
  expect(
    (await request(app).get(signaturePath).set(p).expect(200)).body,
  ).toEqual({ verdict: 'UNSIGNED' });
  expect(chart.body.items).toContainEqual(
    expect.objectContaining({
      key: 'pulse',
      value: '73',
      original: '72',
      source: 'Doctor Verified',
    }),
  );
  expect(chart.text).toContain('Synthetic A');
  expect((await read(n)).text).not.toMatch(
    /Synthetic A|answer-0|Doctor Verified/,
  );
  const rows = await db.visitEntry.findMany({ where: { tokenId: second.id } });
  expect(JSON.stringify(rows)).not.toMatch(
    /Synthetic A|Fictional reason|pulse|temperature/,
  );
  await expect(
    db.visitEntry.delete({ where: { id: rows[0]!.id } }),
  ).rejects.toThrow(/immutable/);
  await decide(2, 'CARE_TEAM', false);
  await request(app).get(signaturePath).set(d).expect(403);
  await read(d).expect(403);
  await post(n, { ...vitals, revision: 5 }).expect(403);
  await status('COMPLETED');
  const download = await request(app)
    .get(`/api/exchange/${second.id}/fhir`)
    .set(p)
    .expect(200);
  expect(download.headers['content-type']).toMatch(/application\/fhir\+json/);
  expect(download.headers['cache-control']).toContain('no-store');
  expect(download.body.entry).toContainEqual(
    expect.objectContaining({
      resource: expect.objectContaining({
        resourceType: 'Observation',
        valueQuantity: {
          value: 73,
          unit: 'bpm',
          system: 'http://unitsofmeasure.org',
          code: '/min',
        },
        status: 'final',
      }),
    }),
  );
  expect(download.body.entry).toContainEqual(
    expect.objectContaining({
      resource: expect.objectContaining({
        resourceType: 'ClinicalImpression',
        summary: 'Synthetic A',
        note: [{ text: 'Synthetic B' }],
      }),
    }),
  );
  expect(download.text).not.toMatch(/Fictional reason|VD-002|@demo.test/);
  await decide(3, 'INTAKE', false);
  await request(app).get(`/api/exchange/${second.id}/fhir`).set(p).expect(403);
  const receipt = await db.opToken.findUniqueOrThrow({
    where: { id: second.id },
  });
  const publicView = await request(app)
    .get(`/api/receipts/${receipt.receipt}`)
    .expect(200);
  expect(publicView.text).not.toMatch(
    /ORDER_ADJUSTED|Synthetic A|Fictional reason|pulse/,
  );
  const event = await db.queueEvent.findFirstOrThrow({
    where: { tokenId: second.id, eventType: 'ORDER_ADJUSTED' },
  });
  expect(event.reason).toBeNull();
  const roots = new Map<string, string>();
  const chain: Chain = {
    network: 'demo',
    address: 'visit-fixture',
    async read(batch) {
      return {
        root: roots.get(batch) ?? ZeroHash,
        timestamp: 42,
        transactionHash: id(batch),
        confirmations: 2,
      };
    },
    async submit(batch, root) {
      roots.set(batch, root);
      return id(batch);
    },
  };
  await runAnchor(chain, hospitalId);
  expect((await verify(event.id, hospitalId, chain)).verdict).toBe('VERIFIED');
}, 30000);
