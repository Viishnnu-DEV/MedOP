import { it, expect } from 'vitest';
import { Wallet } from 'ethers';
import request from 'supertest';
import { app } from '../src/app';
import { auth } from '../src/modules/auth/service';
import { documentHash, signatureHash } from '../src/modules/verify/private';

it('keeps v4 encrypted commitments stable and domain separated', () => {
  expect(documentHash({ metadata: 'meta', envelope: 'sealed' })).toBe(
    '0x1a22b5b17e081364e8cd8f08a24b2b69b87d4b0a7e1057b1fec390ac95c80c7b',
  );
  expect(signatureHash('digest', 'sealed')).toBe(
    '0x8352e5354286c85e0ea8fa625cd642407572b26cbcf18543f79dae49ae5a4c60',
  );
});
it('requires password and wallet ownership, rejects replay and revokes sessions on unlink', async () => {
  const password = 'Demo@12345';
  const { tokens } = await auth.register({
    email: 'wallet-test@demo.test',
    displayName: 'Demo',
    password,
  });
  const wallet = Wallet.createRandom();
  const post = (path: string) =>
    request(app)
      .post('/api/wallet/' + path)
      .set('X-MediChain-Request', '1');
  const privatePost = (path: string) =>
    post(path).set('Cookie', `access=${tokens.access}`);
  async function answer(link = false) {
    const { body } = await (
      link ? privatePost('link/challenge') : post('login/challenge')
    ).expect(200);
    expect(JSON.stringify(body)).not.toContain('demo.test');
    return {
      nonce: body.message.nonce,
      signature: await wallet.signTypedData(
        body.domain,
        body.types,
        body.message,
      ),
    };
  }
  await privatePost('link')
    .send({ ...(await answer(true)), password: 'wrong' })
    .expect(403);
  await privatePost('link')
    .send({ ...(await answer(true)), password })
    .expect(204);
  await post('login')
    .send(await answer(true))
    .expect(403);
  const proof = await answer();
  const login = await post('login').send(proof).expect(200);
  expect(login.body.user.role).toBe('PATIENT');
  expect(login.text).not.toContain(wallet.address);
  await post('login').send(proof).expect(403);
  await privatePost('link').send({ unlink: true, password }).expect(204);
  await post('login')
    .send(await answer())
    .expect(403);
  await request(app)
    .get('/api/auth/me')
    .set('Cookie', `access=${tokens.access}`)
    .expect(401);
});
