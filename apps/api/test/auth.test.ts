import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { expect, it, afterAll } from 'vitest';
import { app } from '../src/app';
import { db } from '../src/db';
const email = `${randomUUID()}@demo.test`;
const credentials = {
  email,
  password: 'Synthetic!123',
  displayName: 'Fixture',
};
afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});
it('enforces registration role, CSRF and session rotation and revocation', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(credentials).expect(403);
  await agent
    .post('/api/auth/register')
    .set('X-MediChain-Request', '1')
    .send({ ...credentials, role: 'ADMIN' })
    .expect(400);
  const registered = await agent
    .post('/api/auth/register')
    .set('X-MediChain-Request', '1')
    .send(credentials)
    .expect(201);
  expect(registered.body.user.role).toBe('PATIENT');
  const cookies = ([] as string[])
    .concat(registered.headers['set-cookie'] ?? [])
    .map((s) => s.split(';')[0])
    .join('; ');
  await agent.get('/api/auth/me').expect(200);
  await agent
    .post('/api/auth/refresh')
    .set('X-MediChain-Request', '1')
    .expect(200);
  await request(app).get('/api/auth/me').set('Cookie', cookies).expect(401);
  await agent
    .post('/api/auth/logout')
    .set('X-MediChain-Request', '1')
    .expect(204);
  await agent.get('/api/auth/me').expect(401);
});
it('limits failed sign-ins', async () => {
  for (let i = 0; i < 11; i++)
    await request(app)
      .post('/api/auth/login')
      .set('X-MediChain-Request', '1')
      .send({ identifier: 'absent@demo.test', password: 'invalid' })
      .expect(i === 10 ? 429 : 401);
}, 20000);
