import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../src/app';

it('lists active departments publicly and restricts management by staff role', async () => {
  const { body: hospitals } = await request(app)
    .get('/api/hospitals')
    .expect(200);
  const id = hospitals.find(
    (h: { name: string }) => h.name === 'DemoCare Hospital',
  ).id;
  const { body: departments } = await request(app)
    .get(`/api/hospitals/${id}/departments`)
    .expect(200);
  expect(departments.map((d: { code: string }) => d.code)).toEqual(
    expect.arrayContaining(['GM', 'CARD', 'PED', 'ORTH']),
  );
  await request(app).get('/api/admin/staff').expect(401);
  const manager = request.agent(app);
  await manager
    .post('/api/auth/login')
    .set('X-MediChain-Request', '1')
    .send({ identifier: 'manager@demo.test', password: 'Demo@12345' })
    .expect(200);
  await manager.get('/api/admin/departments').expect(200);
  await manager.get('/api/admin/staff').expect(403);
});
