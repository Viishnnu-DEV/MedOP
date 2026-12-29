import { expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { auth } from '../src/modules/auth/service';
import { issue } from '../src/modules/tokens/service';
import { db } from '../src/db';
import { bundle } from '../src/modules/visits/fhir';
import { vitalFields } from '@medichain/shared';

it('creates linked, fresh FHIR resources without inventing measurements or mixing units', () => {
  const date = new Date('2026-12-29');
  const data = {
    tokenNumber: 'TEST-111',
    status: 'COMPLETED' as const,
    revision: 3,
    canEnter: false,
    abha: null,
    items: [],
  };
  const empty = bundle(data, date);
  expect(empty.entry.map((e) => e.resource.resourceType)).toEqual([
    'Patient',
    'Encounter',
  ]);
  expect(empty.entry[0]!.resource.identifier).toBeUndefined();
  const filled = bundle(
    {
      ...data,
      items: vitalFields.map(([key, label, unit], i) => ({
        key,
        label,
        unit,
        value: String([120, 80, 74, 97, 36.6, 18, 99][i]),
        original: '',
        source: 'Hospital Record',
        flagged: false,
        acknowledged: false,
      })),
    },
    date,
  );
  expect(filled.entry[0]!.fullUrl).not.toBe(empty.entry[0]!.fullUrl);
  expect(
    filled.entry.slice(2).map((e) => e.resource.valueQuantity),
  ).toMatchObject([
    { value: 120, code: 'mm[Hg]' },
    { value: 80, code: 'mm[Hg]' },
    { value: 74, code: '/min' },
    { value: 97, code: '%' },
    { value: 36.6, code: 'Cel' },
    { value: 18, code: '/min' },
    { value: 99, code: 'mg/dL' },
  ]);
  for (const { resource } of filled.entry.slice(2)) {
    expect(resource.subject).toEqual({ reference: filled.entry[0]!.fullUrl });
    expect(resource.encounter).toEqual({ reference: filled.entry[1]!.fullUrl });
  }
});

it('scopes patient input, sandbox linkage, doctor corrections and aggregate admin reporting', async () => {
  const hospital = await db.hospital.create({
    data: { name: 'Exchange demo', address: 'Demo' },
  });
  const hospitalId = hospital.id;
  const dept = await db.department.create({
    data: { hospitalId, name: 'Demo', code: 'EX' },
  });
  const departmentId = dept.id;
  const account = async (
    role: 'PATIENT' | 'ADMIN' | 'DOCTOR',
    alias: string,
  ) => {
    const user = await db.user.create({
      data: {
        role,
        hospitalId: role === 'PATIENT' ? null : hospitalId,
        displayName: 'Demo',
        email: `ex-${alias}@demo.test`,
        passwordHash: 'disabled',
      },
    });
    return {
      user,
      headers: {
        Cookie: `access=${(await auth.issue(user.id)).access}`,
        'X-MediChain-Request': '1',
      },
    };
  };
  const a = await account('PATIENT', 'owner'),
    b = await account('PATIENT', 'other'),
    admin = await account('ADMIN', 'admin'),
    doctor = await account('DOCTOR', 'doctor');
  await db.doctorAssignment.create({
    data: { departmentId, userId: doctor.user.id },
  });
  const token = await issue(a.user, { hospitalId, departmentId });
  const path = `/api/exchange/${token.id}`;
  const save = (body: object) =>
    request(app).post(path).set(a.headers).send(body);
  const decide = (purpose: string, revision: number, granted = true) =>
    request(app)
      .post('/api/consents')
      .set(a.headers)
      .send({ hospitalId, purpose, revision, policy: 1, granted })
      .expect(201);
  const test = {
    kind: 'ayush',
    system: 'Siddha',
    practices: 'Synthetic routine',
    products: 'Fictional blend',
    duration: '12 days',
    revision: 0,
  };
  await save(test).expect(403);
  await decide('INTAKE', 0);
  await save(test).expect(403);
  await decide('CARE_TEAM', 1);
  await save({ ...test, system: 'Unknown' }).expect(400);
  await save({ ...test, products: '  ' }).expect(400);
  await save({ ...test, abha: '12345678901234' }).expect(400);
  await save(test).expect(204);
  await save({ ...test, revision: 1 }).expect(409);
  await save({ kind: 'sandbox', linked: true, revision: 1 }).expect(204);
  const view = (await request(app).get(path).set(a.headers).expect(200)).body;
  expect(view.abha).toMatch(/^DEMO-[0-9A-F]{16}$/);
  expect(view.items).toContainEqual(
    expect.objectContaining({
      value: test.products,
      source: 'Patient Reported',
    }),
  );
  await request(app)
    .get(path + '/fhir')
    .set(b.headers)
    .expect(404);
  await request(app).get(path).set(admin.headers).expect(403);
  await request(app).post(path).set(doctor.headers).send(test).expect(403);
  const chart = `/api/visits/${departmentId}/${token.tokenNumber}?date=${new Date().toISOString().slice(0, 10)}`;
  const staff = await request(app).get(chart).set(doctor.headers).expect(200);
  expect(staff.text).not.toContain(view.abha);
  await request(app).post(chart).set(doctor.headers).send(test).expect(400);
  await request(app)
    .post(`/api/departments/${departmentId}/call-next`)
    .set(doctor.headers)
    .expect(200);
  await request(app)
    .patch(`/api/tokens/${token.id}/status`)
    .set(doctor.headers)
    .send({ action: 'IN_CONSULTATION' })
    .expect(200);
  await request(app)
    .post(chart)
    .set(doctor.headers)
    .send({
      kind: 'verify',
      revision: 2,
      key: 'ayush-products',
      value: 'Reviewed blend',
    })
    .expect(204);
  const result = await request(app)
    .get(path + '/fhir')
    .set(a.headers)
    .expect(200);
  expect(result.text).toContain(view.abha);
  expect(result.text).toContain(test.products);
  expect(result.text).toContain('Reviewed blend');
  for (const forbidden of [
    a.user.id,
    doctor.user.id,
    token.id,
    hospitalId,
    token.tokenNumber,
    '@demo.test',
    'envelope',
  ])
    expect(result.text).not.toContain(forbidden);
  const stored = await db.visitEntry.findMany({ where: { tokenId: token.id } });
  expect(JSON.stringify(stored)).not.toMatch(/Siddha|blend|DEMO-|routine/);
  await save({ kind: 'sandbox', linked: false, revision: 3 }).expect(204);
  expect(
    (
      await request(app)
        .get(path + '/fhir')
        .set(a.headers)
    ).text,
  ).not.toContain(view.abha);
  await request(app)
    .get('/api/admin/proof-summary')
    .set(doctor.headers)
    .expect(403);
  expect(
    (
      await request(app)
        .get('/api/admin/proof-summary')
        .set(admin.headers)
        .expect(200)
    ).body,
  ).toEqual({ confirmed: 0, failed: 0, pending: 0 });
  await decide('INTAKE', 2, false);
  await request(app).get(path).set(a.headers).expect(403);
}, 30000);
