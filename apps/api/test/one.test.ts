import { it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { purgeDrafts } from '../src/modules/one/kiosk';
import { qrHash } from '../src/lib/qr';
import { makeCard } from '../src/modules/one/storage';
const post = (path: string, data: object) =>
  request(app)
    .post('/api/one/kiosk/' + path)
    .set('X-MediChain-Request', '1')
    .send(data);
const person = {
  name: 'Synthetic One',
  age: 29,
  year: new Date().getFullYear() - 29,
  gender: 'female',
  mobile: '0000000011',
};
it('requires the correct card and year, warns about duplicates and purges abandoned ciphertext', async () => {
  const { body } = await post('card', { person, lang: 'ta' }).expect(200);
  await post('card', { person, lang: 'ta' }).expect(409);
  await post('card', {
    person: { code: body.code, year: person.year - 1 },
    lang: 'en',
  }).expect(404);
  const key = body.key;
  const where = { session: qrHash(key) };
  await post('progress', {
    key,
    answers: { problem: ['fever'] },
    share: true,
    submit: false,
  }).expect(200);
  const d = await db.kioskDraft.findUniqueOrThrow({ where });
  expect(d.tokenId).toBeNull();
  expect(d.envelope).not.toContain('fever');
  expect(await db.verifiedRecord.count({ where: { cardId: d.cardId } })).toBe(
    0,
  );
  await db.kioskDraft.update({ where, data: { expiresAt: new Date(0) } });
  await purgeDrafts();
  expect(await db.kioskDraft.findUnique({ where })).toBeNull();
});
it('publishes a real emergency token before submission, restricts chart access and preserves the alert on reset', async () => {
  const {
    body: { key },
  } = await post('card', {
    person: { ...person, mobile: '0000000012' },
    lang: 'hi',
  }).expect(200);
  const input = {
    key,
    answers: { problem: ['chest'] },
    share: true,
    submit: false,
  };
  await post('progress', { ...input, share: false, submit: true }).expect(409);
  const {
    body: { tokenNumber },
  } = await post('progress', input).expect(200);
  const { token, cardId } = await db.kioskDraft.findUniqueOrThrow({
    where: { session: qrHash(key) },
    include: { token: true },
  });
  expect(token?.tokenNumber).toBe(tokenNumber);
  await post('end', { key }).expect(204);
  await post('progress', input).expect(404);
  for (const name of ['nurse.gm', 'doctor.gm']) {
    const u = await db.user.findUniqueOrThrow({
      where: { email: name + '@demo.test' },
    });
    const r = await request(app)
      .get('/api/one/doctor/queue/' + token!.departmentId)
      .set('Cookie', `access=${(await auth.issue(u.id)).access}`)
      .expect(name === 'doctor.gm' ? 200 : 403);
    if (name === 'doctor.gm')
      expect(r.body).toContainEqual(
        expect.objectContaining({
          tokenNumber,
          chart: expect.objectContaining({
            alerts: [expect.objectContaining({ value: 'chest' })],
            submitted: false,
          }),
        }),
      );
  }
  expect(await db.verifiedRecord.count({ where: { cardId } })).toBe(0);
});
it('recognizes the seeded card but withholds identity and history after declining consent', async () => {
  const lookup = makeCard({
    ...person,
    year: 1994,
    mobile: '0000000098',
  }).lookup;
  const card = await db.hospitalCard.findUniqueOrThrow({ where: { lookup } });
  const { body } = await post('card', {
    person: { code: card.code, year: 1994 },
    lang: 'ml',
  }).expect(200);
  expect(body.name).toBe('Demo Mira');
  expect(body.last).toMatch(/^\d{4}-\d\d-\d\d$/);
  await post('progress', {
    key: body.key,
    share: false,
    submit: true,
    answers: {},
  }).expect(200);
  const { token } = await db.kioskDraft.findUniqueOrThrow({
    where: { session: qrHash(body.key) },
    include: { token: true },
  });
  const actor = await db.user.findUniqueOrThrow({
    where: { email: 'doctor.gm@demo.test' },
  });
  const cookie = `access=${(await auth.issue(actor.id)).access}`;
  const result = await request(app)
    .get('/api/one/doctor/queue/' + token!.departmentId)
    .set('Cookie', cookie)
    .expect(200);
  expect(result.body).toContainEqual(
    expect.objectContaining({ id: token!.id, chart: null }),
  );
  await request(app)
    .get('/api/one/doctor/history/' + token!.id)
    .set('Cookie', cookie)
    .expect(404);
});
