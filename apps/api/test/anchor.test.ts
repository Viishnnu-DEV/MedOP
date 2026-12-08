import { expect, it } from 'vitest';
import { id, ZeroHash } from 'ethers';
import { merkle, proofRoot } from '../src/lib/merkle';
import { db } from '../src/db';
import { runAnchor } from '../src/blockchain/anchorWorker';
import { verify } from '../src/modules/verify/service';
import { issue } from '../src/modules/tokens/service';
import type { Chain } from '../src/blockchain/chainClient';
import { randomUUID } from 'node:crypto';
it.each([1, 3, 5, 6])('verifies every proof in a tree of %i leaves', (n) => {
  const leaves = Array.from({ length: n }, (_, i) => id(String(i))),
    tree = merkle(leaves);
  leaves.forEach((l, i) =>
    expect(proofRoot(l, tree.proofs[i]!)).toBe(tree.root),
  );
});
it('recovers a mined submission with a lost response, and flags changed canonical inputs', async () => {
  const hospital = await db.hospital.create({
    data: { name: 'Fixture', address: 'Fixture' },
  });
  const d = await db.department.create({
    data: { code: 'TEST', name: 'Fixture', hospitalId: hospital.id },
  });
  const patient = await db.user.findFirstOrThrow({
    where: { email: 'patient.a@demo.test' },
  });
  const t = await issue(patient, {
    hospitalId: hospital.id,
    departmentId: d.id,
  });
  const event = await db.queueEvent.findFirstOrThrow({
    where: { tokenId: t.id },
  });
  let offline = true,
    mined = ZeroHash,
    broadcasts = 0;
  const chain: Chain = {
    address: 'local-fixture',
    network: 'test',
    async read() {
      if (offline) throw Error();
      return {
        root: mined,
        timestamp: 42,
        transactionHash: id('tx'),
        confirmations: 2,
      };
    },
    async submit(_batch, root) {
      broadcasts++;
      mined = root;
      throw Error('Lost response');
    },
  };
  const retry = () =>
    db.blockchainAnchor.updateMany({
      where: { network: 'test' },
      data: { retryAt: new Date(0) },
    });
  await runAnchor(chain, hospital.id);
  expect((await verify(event.id, hospital.id, chain)).verdict).toBe(
    'PENDING_ANCHOR',
  );
  offline = false;
  await retry();
  await runAnchor(chain, hospital.id);
  await retry();
  await runAnchor(chain, hospital.id);
  expect(broadcasts).toBe(1);
  expect((await verify(event.id, hospital.id, chain)).verdict).toBe('VERIFIED');
  offline = true;
  expect((await verify(event.id, hospital.id, chain)).verdict).toBe(
    'CHAIN_UNAVAILABLE',
  );
  await db.opToken.update({
    where: { id: t.id },
    data: { publicRef: randomUUID() },
  });
  expect((await verify(event.id, hospital.id, chain)).verdict).toBe('MISMATCH');
}, 30000);
