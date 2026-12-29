import { expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { issue } from '../src/modules/tokens/service';
import { offlineAdapter } from '../src/modules/documents/adapter';
import sharp from 'sharp';

const samples = ['../web/public/demo-files', 'apps/web/public/demo-files']
  .map((path) => resolve(process.cwd(), path))
  .find((path) => existsSync(path))!;
const lab = () => readFileSync(resolve(samples, 'lab.png'));
const prescription = () => readFileSync(resolve(samples, 'prescription.png'));

it('never invents a value for a scan the offline adapter does not recognise', async () => {
  const output = await offlineAdapter.extract(
    Buffer.from('anything'),
    'Lab report',
  );
  expect(output).toHaveLength(1);
  expect(output[0]).toMatchObject({ value: null, confidence: null });
});

it('stores private scans, extracts only allowed content, and keeps verification doctor-only', async () => {
  const hospital = await db.hospital.create({
    data: { name: 'Synthetic documents', address: 'Demo' },
  });
  const hospitalId = hospital.id;
  const department = await db.department.create({
    data: { name: 'Document demo', code: 'DD', hospitalId },
  });
  const departmentId = department.id;
  const doctor = await db.user.create({
    data: {
      role: 'DOCTOR',
      hospitalId,
      displayName: 'Demo',
      email: 'dddoc@demo.test',
      passwordHash: 'disabled',
    },
  });
  const nurse = await db.user.create({
    data: {
      role: 'NURSE',
      hospitalId,
      displayName: 'Demo',
      email: 'ddnurse@demo.test',
      passwordHash: 'disabled',
    },
  });
  await db.doctorAssignment.create({
    data: { departmentId, userId: doctor.id },
  });
  await db.nurseAssignment.create({ data: { departmentId, userId: nurse.id } });
  const patient = await db.user.create({
    data: {
      role: 'PATIENT',
      displayName: 'Demo',
      email: 'ddpatient@demo.test',
      passwordHash: 'disabled',
    },
  });
  const token = await issue(patient, { departmentId, hospitalId });
  const headers = async (user: { id: string }) => ({
    Cookie: `access=${(await auth.issue(user.id)).access}`,
    'X-MediChain-Request': '1',
  });
  const p = await headers(patient),
    d = await headers(doctor),
    n = await headers(nurse);
  const grant = (purpose: string, revision: number, granted = true) =>
    request(app)
      .post('/api/consents')
      .set(p)
      .send({ hospitalId, purpose, policy: 1, revision, granted })
      .expect(201);

  const upload = (
    headers: typeof p,
    kind: string,
    body: Buffer,
    mime = 'image/png',
  ) =>
    request(app)
      .post(`/api/documents/${token.id}?kind=${kind}`)
      .set(headers)
      .set('Content-Type', mime)
      .send(body);

  // Consent gates both listing and storing. Staff additionally need the care-team grant.
  await request(app).get(`/api/documents/${token.id}`).set(p).expect(403);
  await grant('DOCUMENTS', 0);
  await request(app).get(`/api/documents/${token.id}`).set(d).expect(403);
  await grant('CARE_TEAM', 1);
  await request(app).get(`/api/documents/${token.id}`).set(p).expect(200);
  await request(app).get(`/api/documents/${token.id}`).set(d).expect(200);
  await request(app).get(`/api/documents/${token.id}`).set(n).expect(403);

  const stored = await upload(p, 'Lab report', lab()).expect(201);
  const documentId: string = stored.body.id;
  const proofUrl = `/api/documents/${token.id}/${documentId}/proof`;
  const check = await request(app).get(proofUrl).set(p).expect(200);
  expect(check.body.verdict).toBe('PENDING_ANCHOR');
  expect(check.text).not.toMatch(/preview|glucose|Lab report|envelope/);
  await request(app).get(proofUrl).set(n).expect(403);
  const wrongKind = await upload(p, 'Prescription', lab()).expect(201);

  // Bad input is rejected before anything is written.
  await upload(p, 'Lab report', Buffer.from('not an image')).expect(400);
  await upload(p, 'Lab report', lab(), 'image/gif').expect(400);
  await upload(p, 'Lab report', Buffer.alloc(2 * 1024 * 1024 + 1)).expect(413);

  // Without the extraction grant the scan is stored but no text is returned.
  let view = await request(app)
    .get(`/api/documents/${token.id}/${documentId}`)
    .set(p)
    .expect(200);
  expect(view.body.preview.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(view.body.fields).toBeNull();
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/extract`)
    .set(p)
    .expect(403);

  await grant('EXTRACTION', 2);
  // A freshly rendered scan cannot match the bundled mock fingerprints.
  const page = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="180">
    <rect width="960" height="180" fill="white"/>
    <text x="60" y="115" font-family="sans-serif" font-size="70" fill="black">Demo Sample 4728</text></svg>`),
  )
    .jpeg()
    .toBuffer();
  const custom = await upload(p, 'Lab report', page, 'image/jpeg').expect(201);
  const customUrl = `/api/documents/${token.id}/${custom.body.id}`;
  await request(app)
    .post(customUrl + '/extract')
    .set(p)
    .expect(204);
  const extracted = await request(app).get(customUrl).set(d).expect(200);
  expect(extracted.body.fields[0]).toMatchObject({
    label: 'Printed line 1',
    value: expect.stringContaining('4728'),
  });
  expect(extracted.body.fields[0].verified).toBeUndefined();
  // A mismatched sample is not treated as a match: one blank field, no invented value.
  await request(app)
    .post(`/api/documents/${token.id}/${wrongKind.body.id}/extract`)
    .set(p)
    .expect(204);
  const mismatch = await request(app)
    .get(`/api/documents/${token.id}/${wrongKind.body.id}`)
    .set(p)
    .expect(200);
  expect(mismatch.body.fields).toEqual([
    expect.objectContaining({ value: null, confidence: null }),
  ]);

  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/extract`)
    .set(p)
    .expect(204);
  // Extraction is append-only: a second attempt is a conflict, not a duplicate row.
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/extract`)
    .set(p)
    .expect(409);

  view = await request(app)
    .get(`/api/documents/${token.id}/${documentId}`)
    .set(p)
    .expect(200);
  expect(view.body.fields).toHaveLength(2);
  expect(view.body.fields[0]).toMatchObject({
    label: 'Sample glucose',
    value: '102 mg/dL',
    confidence: 0.96,
  });
  expect(JSON.stringify(view.body)).not.toMatch(/Doctor Verified/);

  // Verification needs a doctor and an active consultation.
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(d)
    .send({ field: 0, value: '102 mg/dL' })
    .expect(409);
  await request(app)
    .post(`/api/departments/${departmentId}/call-next`)
    .set(d)
    .expect(200);
  await request(app)
    .patch(`/api/tokens/${token.id}/status`)
    .set(d)
    .send({ action: 'IN_CONSULTATION' })
    .expect(200);

  const review = { field: 0, value: 'Fictional corrected value' };
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(n)
    .send(review)
    .expect(403);
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(p)
    .send(review)
    .expect(403);
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(d)
    .send({ ...review, field: 9 })
    .expect(409);
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(d)
    .send(review)
    .expect(204);
  // One recorded action per field; the original extraction is preserved.
  await request(app)
    .post(`/api/documents/${token.id}/${documentId}/review`)
    .set(d)
    .send(review)
    .expect(409);

  view = await request(app)
    .get(`/api/documents/${token.id}/${documentId}`)
    .set(p)
    .expect(200);
  expect(view.body.fields[0]).toMatchObject({
    value: 'Fictional corrected value',
    verified: true,
    original: '102 mg/dL',
  });
  expect(view.text).not.toContain(doctor.id);
  expect(view.body.fields[0].region).toEqual(expect.any(Array));

  // Stored bytes and metadata never contain readable clinical text.
  const rows = await db.visitDocument.findMany({
    where: { tokenId: token.id },
  });
  const entries = await db.documentEntry.findMany({
    where: { documentId: rows[0]!.id },
  });
  expect(JSON.stringify([...rows, ...entries])).not.toMatch(
    /Sample glucose|Fictional corrected|102 mg\/dL/,
  );
  await expect(
    db.visitDocument.delete({ where: { id: rows[0]!.id } }),
  ).rejects.toThrow(/immutable/);
  await expect(
    db.documentEntry.delete({ where: { id: entries[0]!.id } }),
  ).rejects.toThrow(/immutable/);

  // Withdrawal stops new uploads and hides extracted text immediately.
  await grant('EXTRACTION', 3, false);
  view = await request(app)
    .get(`/api/documents/${token.id}/${documentId}`)
    .set(p)
    .expect(200);
  expect(view.body.fields).toBeNull();
  await grant('DOCUMENTS', 4, false);
  await request(app).get(proofUrl).set(d).expect(403);
  await upload(p, 'Lab report', prescription()).expect(403);
  await request(app).get(`/api/documents/${token.id}`).set(p).expect(403);
}, 30000);
