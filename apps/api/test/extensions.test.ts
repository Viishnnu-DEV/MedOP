import { it, expect } from 'vitest';
import request from 'supertest';
import { TOTP } from 'otpauth';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { changes, publish } from '../src/realtime/events';
const csrf = { 'X-MediChain-Request': '1' };
async function as(alias: string) {
  const { id } = await db.user.findUniqueOrThrow({
    where: { email: alias + '@demo.test' },
  });
  return { ...csrf, Cookie: `access=${(await auth.issue(id)).access}` };
}
const forbidden =
  /patientId|displayName|phone|email|medical|diagnosis|reason|alias|comment|assistance|note|ownerId|actorId|@demo.test/i;
it('scopes profiles, locks holds and keeps operations out of public surfaces', async () => {
  const p = await as('patient.a'),
    other = await as('patient.b'),
    r = await as('reception'),
    m = await as('manager');
  const d = await db.department.findFirstOrThrow({ where: { code: 'ORTH' } });
  const dep = await request(app)
    .post('/api/me/dependents')
    .set(p)
    .send({ alias: 'Child' })
    .expect(201);
  const data = {
    hospitalId: d.hospitalId,
    departmentId: d.id,
    dependentId: dep.body.id,
  };
  await request(app).post('/api/tokens').set(other).send(data).expect(404);
  const { body: t } = await request(app)
    .post('/api/tokens')
    .set(p)
    .send(data)
    .expect(201);
  const op = (headers: typeof p, action: string, extra = {}) =>
    request(app)
      .post(`/api/tokens/${t.id}/operations`)
      .set(headers)
      .send({ action, ...extra });
  await op(other, 'request').expect(404);
  await op(p, 'request').expect(200);
  await op(p, 'approve').expect(403);
  await op(m, 'approve').expect(200);
  await op(p, 'request').expect(409);
  const control = (body: object) =>
    request(app).patch(`/api/departments/${d.id}/control`).set(m).send(body);
  await control({
    supportEnabled: true,
    paused: true,
    bulletin: 'Delay: 10 minutes',
  }).expect(200);
  await op(r, 'arrival').expect(200);
  await op(r, 'note', { note: 'Awaiting paperwork' }).expect(200);
  await op(r, 'assistance', { enabled: true }).expect(200);
  await op(r, 'note', { note: 'medical information' }).expect(400);
  const call = () =>
    request(app).post(`/api/departments/${d.id}/call-next`).set(m);
  await call().expect(409);
  await control({ paused: false }).expect(200);
  await call().expect(409);
  const display = await request(app).get(`/api/display/${d.id}`).expect(200);
  expect(display.text).not.toMatch(forbidden);
  expect(display.body.next).toEqual([t.tokenNumber]);
  const poster = await request(app)
    .get(`/api/departments/${d.id}/poster`)
    .set(r)
    .expect(200);
  expect(poster.body.url).toMatch(/\/check-in\/[a-f0-9-]{36}$/);
  await request(app).get(`/api/check-in/${d.publicRef}`).expect(200);
  const notices = await request(app)
    .get('/api/me/notifications')
    .set(p)
    .expect(200);
  expect(notices.text).not.toMatch(forbidden);
  expect(notices.text).toContain('Delay announced');
  await request(app)
    .get(`/api/departments/${d.id}/report.csv`)
    .set(m)
    .expect(200, /WAITING,1/);
  await control({ closedDays: [new Date().getUTCDay()] }).expect(200);
  await request(app)
    .post('/api/tokens')
    .set(other)
    .send({ departmentId: d.id, hospitalId: d.hospitalId })
    .expect(409);
  await control({
    closedDays: [],
    holidays: [new Date().toISOString().slice(0, 10)],
  }).expect(200);
  await request(app)
    .post('/api/tokens')
    .set(other)
    .send({ departmentId: d.id, hospitalId: d.hospitalId })
    .expect(409);
  const events = await db.queueEvent.findMany({ where: { tokenId: t.id } });
  expect(events.map((e) => e.eventType)).toContain('HOLD_APPROVED');
  expect(
    events.every((e) => e.eventHash.length === 66 && e.newStatus === 'WAITING'),
  ).toBe(true);
  await control({ holidays: [] }).expect(200);
  const own = await request(app)
    .post('/api/tokens')
    .set(p)
    .send({ hospitalId: d.hospitalId, departmentId: d.id })
    .expect(201);
  const path = `/api/tokens/${own.body.id}`;
  await request(app)
    .post(path + '/operations')
    .set(p)
    .send({ action: 'request' })
    .expect(200);
  await request(app)
    .post(path + '/operations')
    .set(m)
    .send({ action: 'reject' })
    .expect(200);
  await request(app)
    .post(path + '/operations')
    .set(p)
    .send({ action: 'request' })
    .expect(409);
  await request(app)
    .patch(path + '/status')
    .set(m)
    .send({ action: 'CALLED' })
    .expect(409);
  await request(app)
    .patch(path + '/status')
    .set(p)
    .send({ action: 'CANCELLED', reason: 'Changed plans' })
    .expect(200);
  expect(
    await db.notice.count({
      where: { tokenId: own.body.id, kind: 'Token cancelled' },
    }),
  ).toBe(1);
  expect(
    await db.queueEvent.count({
      where: { tokenId: own.body.id, eventType: 'HOLD_REJECTED' },
    }),
  ).toBe(1);
  let payload: unknown;
  changes.once('change', (value) => (payload = value));
  publish({ ...t, note: 'private' });
  expect(JSON.stringify(payload)).not.toMatch(forbidden);
});
it('limits receipts to audit facts and accepts a single queue-only rating', async () => {
  const p = await as('sample-0'),
    admin = await as('admin');
  const t = await db.opToken.findFirstOrThrow({
    where: { patient: { email: 'sample-0@demo.test' } },
  });
  const receipt = await request(app)
    .get(`/api/receipts/${t.receipt}`)
    .expect(200);
  expect(receipt.text).not.toMatch(forbidden);
  expect(receipt.body.events).toHaveLength(4);
  await db.opToken.update({ where: { id: t.id }, data: { rating: null } });
  const feedback = (comment: string) =>
    request(app)
      .post(`/api/tokens/${t.id}/feedback`)
      .set(p)
      .send({ rating: 4, comment });
  await feedback('private medical text').expect(400);
  await feedback('x'.repeat(501)).expect(400);
  await feedback('Easy check-in').expect(200);
  await feedback('Easy check-in').expect(404);
  await request(app).get('/api/admin/insights').set(p).expect(403);
  const rows = await request(app)
    .get('/api/admin/insights')
    .set(admin)
    .expect(200);
  expect(rows.text).toContain('"rating":4');
  expect(rows.body).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        called: 1,
        paired: 1,
        observed: 6,
        predicted: 10,
        error: 4,
      }),
    ]),
  );
  expect(rows.text).not.toMatch(forbidden);
  await request(app).get('/api/chain/health').set(admin).expect(200);
});
it('requires a fresh second factor and rejects replay', async () => {
  const a = await as('auditor'),
    password = 'Demo@12345';
  const factor = (code?: string) =>
    request(app).post('/api/auth/factor').set(a).send({ password, code });
  const { body } = await factor().expect(200);
  const otp = new TOTP({ secret: body.secret });
  const code = otp.generate({ timestamp: Date.now() - 30000 });
  await factor(code).expect(200);
  const sign = (code?: string) =>
    request(app)
      .post('/api/auth/login')
      .set(csrf)
      .send({ identifier: 'auditor@demo.test', password, code });
  await sign().expect(401);
  await sign(code).expect(401);
  await sign(otp.generate()).expect(200);
});
