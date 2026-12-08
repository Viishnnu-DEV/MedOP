import { keccak256, randomBytes, ZeroHash } from 'ethers';
import { db } from '../db';
import { merkle } from '../lib/merkle';
import { chainClient, confirmations, type Chain } from './chainClient';
import { changes } from '../realtime/events';
const size = () =>
  Math.max(1, Math.min(1000, Number(process.env.ANCHOR_BATCH_SIZE ?? 50)));
async function reserve(chain: Chain, hospitalId?: string) {
  return db.$transaction(async (tx) => {
    const oldest = await tx.queueEvent.findFirst({
      where: {
        batchId: null,
        anchoringStatus: 'PENDING',
        token: { hospitalId },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { token: { select: { hospitalId: true } } },
    });
    if (!oldest) return;
    const rows = await tx.$queryRaw<
      { id: string; event_hash: string }[]
    >`SELECT e.id,e.event_hash FROM queue_events e JOIN op_tokens t ON t.id=e.token_id WHERE t.hospital_id=${oldest.token.hospitalId}::uuid AND e.anchoring_status='PENDING' AND e.batch_id IS NULL ORDER BY e.created_at,e.id LIMIT ${size()} FOR UPDATE OF e SKIP LOCKED`;
    if (!rows.length) return;
    const { root, proofs } = merkle(rows.map((e) => e.event_hash)),
      batchId = keccak256(randomBytes(32));
    await tx.blockchainAnchor.create({
      data: {
        batchId,
        batchRoot: root,
        eventCount: rows.length,
        network: chain.network,
        contractAddress: chain.address,
      },
    });
    for (const [i, row] of rows.entries())
      await tx.queueEvent.update({
        where: { id: row.id },
        data: { batchId, leafIndex: i, merkleProof: proofs[i] },
      });
  });
}
export async function runAnchor(chain = chainClient(), hospitalId?: string) {
  if (!chain.address) return;
  await reserve(chain, hospitalId);
  const candidates = await db.blockchainAnchor.findMany({
    where: {
      network: chain.network,
      contractAddress: chain.address,
      status: { not: 'CONFIRMED' },
      retryAt: { lte: new Date() },
      events: { some: { token: { hospitalId } } },
    },
    orderBy: { retryAt: 'asc' },
    take: 10,
  });
  for (const a of candidates) {
    // One worker owns a short renewable claim. Chain I/O never holds a queue lock.
    const lease = new Date(Date.now() + 120000);
    const claim = { id: a.id, retryAt: lease };
    if (
      !(
        await db.blockchainAnchor.updateMany({
          where: { id: a.id, retryAt: a.retryAt, status: { not: 'CONFIRMED' } },
          data: { retryAt: lease, attempts: { increment: 1 } },
        })
      ).count
    )
      continue;
    try {
      let receipt = await chain.read(a.batchId);
      if (receipt.root === ZeroHash) {
        // A known pending transaction must not be broadcast a second time.
        const state = a.transactionHash
          ? await chain.txState?.(a.transactionHash)
          : undefined;
        if (
          !a.transactionHash ||
          state === 'failed' ||
          (state === 'missing' &&
            a.submittedAt &&
            Date.now() - a.submittedAt.getTime() > 120000)
        ) {
          const hash = await chain.submit(a.batchId, a.batchRoot);
          await db.blockchainAnchor.updateMany({
            where: claim,
            data: {
              status: 'SUBMITTED',
              transactionHash: hash,
              submittedAt: new Date(),
            },
          });
        }
        receipt = await chain.read(a.batchId);
      }
      if (receipt.root !== ZeroHash && receipt.root !== a.batchRoot)
        throw Error('Root mismatch');
      if (
        receipt.root === a.batchRoot &&
        receipt.confirmations >= confirmations()
      ) {
        await db.$transaction(async (tx) => {
          const ok = await tx.blockchainAnchor.updateMany({
            where: claim,
            data: {
              status: 'CONFIRMED',
              transactionHash: receipt.transactionHash,
              confirmedAt: new Date(receipt.timestamp * 1000),
              lastError: null,
            },
          });
          if (ok.count)
            await tx.queueEvent.updateMany({
              where: { batchId: a.batchId },
              data: { anchoringStatus: 'ANCHORED' },
            });
        });
      } else
        await db.blockchainAnchor.updateMany({
          where: claim,
          data: { status: 'SUBMITTED', retryAt: new Date(Date.now() + 5000) },
        });
    } catch {
      await db.blockchainAnchor.updateMany({
        where: claim,
        data: {
          status: 'FAILED',
          lastError: 'Confirmation unavailable',
          retryAt: new Date(
            Date.now() + Math.min(300000, 1000 * 2 ** Math.min(a.attempts, 9)),
          ),
        },
      });
    }
  }
}
export function startWorker() {
  let busy = false;
  const run = async (threshold = false) => {
    if (busy) return;
    busy = true;
    try {
      if (
        !threshold ||
        (await db.queueEvent.count({ where: { batchId: null } })) >= size()
      )
        await runAnchor();
    } catch {
      /* Database errors are retried on the next interval. */
    } finally {
      busy = false;
    }
  };
  const trigger = () => {
    void run(true);
  };
  const timer = setInterval(
    () => void run(),
    1000 * Math.max(1, Number(process.env.ANCHOR_INTERVAL_SECONDS ?? 60)),
  );
  changes.on('change', trigger);
  return () => {
    clearInterval(timer);
    changes.off('change', trigger);
  };
}
