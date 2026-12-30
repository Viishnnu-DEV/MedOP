import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { it, expect } from 'vitest';
import { app } from '../src/app';
import { db } from '../src/db';
import { auth } from '../src/modules/auth/service';
import { changes } from '../src/realtime/events';
import { formHash } from '../src/modules/intake/simple';
import { openEnvelope } from '../src/modules/intake/service';
import { privateVerdict } from '../src/modules/verify/private';
import { runAnchor } from '../src/blockchain/anchorWorker';
import type { Chain } from '../src/blockchain/chainClient';
import { ZeroHash, id } from 'ethers';

async function checkIn(share: boolean) {
  const { id: departmentId, hospitalId } = await db.department.findFirstOrThrow(
    { where: { code: 'GM', hospital: { name: 'DemoCare Hospital' } } },
  );
  const agent = request.agent(app);
  const headers = { 'X-MediChain-Request': '1', 'X-Visit-Key': randomUUID() };
  const post = (path: string, body: object) =>
    agent
      .post('/api/simple/' + path)
      .set(headers)
      .send(body);
  const body = {
    departmentId,
    hospitalId,
    name: 'Fictional Avery',
    age: 32,
    share,
  };
  await post('start', { ...body, age: -1 }).expect(400);
  const { tokenNumber } = (await post('start', body).expect(201)).body;
  const t = await db.opToken.findFirstOrThrow({
    where: { departmentId, tokenNumber },
  });
  const staff = async (alias: string) => {
    const u = await db.user.findUniqueOrThrow({
      where: { email: alias + '@demo.test' },
    });
    return { Cookie: `access=${(await auth.issue(u.id)).access}` };
  };
  return {
    post,
    t,
    agent,
    headers,
    d: await staff('doctor.gm'),
    n: await staff('nurse.gm'),
    path: `/api/visits/${departmentId}/${tokenNumber}?date=${t.serviceDate.toISOString().slice(0, 10)}`,
  };
}

it('keeps queue-only guests private, requires both session factors and revokes the kiosk session', async () => {
  const { post, t, agent, headers, d, path } = await checkIn(false);
  await post('answer', { step: 0, value: true }).expect(403);
  await request(app).get(path).set(d).expect(403);
  expect(await db.visitEntry.count({ where: { tokenId: t.id } })).toBe(0);
  await request(app).get('/api/simple/ticket').set(headers).expect(401);
  await agent
    .get('/api/simple/ticket')
    .set('X-Visit-Key', randomUUID())
    .expect(401);
  await agent.get('/api/simple/ticket').set(headers).expect(200);
  await post('end', {}).expect(204);
  await agent.get('/api/simple/ticket').set(headers).expect(401);
});

it('raises an unfinished alert, protects an immutable form and detects tampering even with staff updates', async () => {
  const { t, post, d, n, path } = await checkIn(true);
  const events: unknown[] = [];
  const collect = (v: unknown) => events.push(v);
  changes.on('care', collect);
  try {
    await post('answer', { step: 0, value: null }).expect(400);
    await post('answer', { step: 0, value: true }).expect(200);
  } finally {
    changes.off('care', collect);
  }
  expect(events).toContainEqual({
    departmentId: t.departmentId,
    serviceDate: t.serviceDate.toISOString().slice(0, 10),
  });
  expect(JSON.stringify(events)).not.toMatch(/chest|avery|patientId/i);
  expect(
    (await request(app).get('/api/intake/alerts').set(n)).body,
  ).toContainEqual(
    expect.objectContaining({
      tokenNumber: t.tokenNumber,
      question: 'Chest pain now?',
    }),
  );
  expect((await request(app).get(path).set(d)).body.profile).toEqual({
    name: 'Fictional Avery',
    age: 32,
  });
  expect((await request(app).get(path).set(n)).body.profile).toBeUndefined();
  await post('answer', { submit: true }).expect(409);
  await post('answer', { step: 0, value: false }).expect(409);
  const answers = [
    true,
    false,
    false,
    false,
    false,
    'Headache',
    'Head',
    6,
    '2 days',
    null,
    'Sample allergy',
  ];
  for (const [step, value] of answers.entries())
    await post('answer', { step, value }).expect(200);
  await post('answer', { submit: true }).expect(200);
  await post('answer', { submit: true }).expect(200);
  const url = '/api/simple/verify/' + t.id;
  await request(app).get(url).set(n).expect(403);
  await request(app).get(url).set(d).expect(200, { result: 'Pending' });
  const roots = new Map<string, string>();
  const chain: Chain = {
    network: 'simple',
    address: '0x' + '1'.repeat(40),
    read: async (k) => ({
      root: roots.get(k) ?? ZeroHash,
      confirmations: 4,
      timestamp: 1700000000,
      transactionHash: id(k),
    }),
    submit: async (k, r) => {
      roots.set(k, r);
      return id(k);
    },
  };
  await runAnchor(chain, t.hospitalId);
  const p = await db.visitEntry.findFirstOrThrow({
    where: { tokenId: t.id },
    include: {
      signature: { include: { proof: { include: { anchor: true } } } },
    },
  });
  const rows = await db.intakeAnswer.findMany({
    where: { tokenId: t.id },
    orderBy: { step: 'asc' },
  });
  expect(JSON.stringify([p, rows])).not.toMatch(
    /Fictional Avery|Sample allergy|Headache/,
  );
  const row = p.signature!;
  const { salt } = openEnvelope(
    { ...p, step: 1, envelope: row.envelope! },
    'form-salt',
  ) as { salt: string };
  const hash = formHash(salt, p.envelope, rows);
  expect(hash).toBe(row.eventHash);
  expect(formHash('0'.repeat(64), p.envelope, rows)).not.toBe(hash);
  expect((await privateVerdict(row, hash, chain)).verdict).toBe('VERIFIED');
  expect(
    (
      await privateVerdict(
        row,
        formHash(salt, p.envelope, rows.slice(1)),
        chain,
      )
    ).verdict,
  ).toBe('MISMATCH');
  expect(
    (
      await privateVerdict(row, hash, {
        ...chain,
        read: async () => {
          throw Error();
        },
      })
    ).verdict,
  ).toBe('CHAIN_UNAVAILABLE');
});
