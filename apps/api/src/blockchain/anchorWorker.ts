import { keccak256, randomBytes, ZeroHash } from 'ethers';
import { db } from '../db';
import { merkle } from '../lib/merkle';
import { chainClient, confirmations, type Chain } from './chainClient';
import { changes } from '../realtime/events';
import { documentHash } from '../modules/verify/private';
import type { Prisma } from '@prisma/client';
type Leaf = { id: string; event_hash: string };
async function storeBatch(
  tx: Prisma.TransactionClient,
  chain: Chain,
  rows: Leaf[],
  kind: 'queue' | 'consent' | 'private',
) {
  if (!rows.length) return;
  const { root, proofs } = merkle(rows.map((e) => e.event_hash)),
    batchId = keccak256(randomBytes(32));
  await tx.blockchainAnchor.create({
    data: {
      batchId,
      batchRoot: root,
      eventCount: rows.length,
      // First submission is immediately eligible even if PostgreSQL's clock
      // runs ahead of the worker. Subsequent retries still use the lease/backoff.
      retryAt: new Date(),
      network: chain.network,
      contractAddress: chain.address,
    },
  });
  if (kind !== 'queue') {
    const payload = {
      data: rows.map((row, i) => ({
        recordId: row.id,
        batchId,
        leafIndex: i,
        merkleProof: proofs[i]!,
      })),
    };
    if (kind === 'private') await tx.privateProof.createMany(payload);
    else await tx.consentProof.createMany(payload);
    return;
  }
  for (const [i, row] of rows.entries())
    await tx.queueEvent.update({
      where: { id: row.id },
      data: { batchId, leafIndex: i, merkleProof: proofs[i] },
    });
}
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
    await storeBatch(tx, chain, rows, 'queue');
  });
}
async function reserveConsent(chain: Chain, hospitalId?: string) {
  return db.$transaction(async (tx) => {
    // The consent table is INSERT/SELECT only. A transaction-scoped lock serializes
    // reservations without granting UPDATE on immutable decision records.
    const [lease] = await tx.$queryRaw<
      { acquired: boolean }[]
    >`SELECT pg_try_advisory_xact_lock(hashtext(current_schema()),hashtext('medichain-consent')) AS acquired`;
    if (!lease?.acquired) return;
    const oldest = await tx.consentRecord.findFirst({
      where: { hospitalId, proof: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { hospitalId: true },
    });
    if (!oldest) return;
    const rows = await tx.$queryRaw<
      Leaf[]
    >`SELECT c.id,c.event_hash FROM consent_records c
      WHERE c.hospital_id=${oldest.hospitalId}::uuid AND NOT EXISTS
      (SELECT 1 FROM consent_proofs p WHERE p.record_id=c.id)
      ORDER BY c.created_at,c.id LIMIT ${size()}`;
    await storeBatch(tx, chain, rows, 'consent');
  });
}
async function reservePrivate(chain: Chain, hospitalId?: string) {
  await db.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw<
      { ok: boolean }[]
    >`SELECT pg_try_advisory_xact_lock(hashtext(current_schema()),hashtext('medichain-private')) AS ok`;
    if (!lock?.ok) return;
    // Backfill Phase 4 uploads in bounded chunks.
    const old = await tx.visitDocument.findMany({
      where: { commitment: null, token: { hospitalId } },
      take: 4,
      select: { id: true, envelope: true, metadata: true },
    });
    if (old.length)
      await tx.privateCommitment.createMany({
        data: old.map((d) => ({
          documentId: d.id,
          eventHash: documentHash(d),
        })),
      });
    const rows = await tx.$queryRaw<Leaf[]>`WITH pending AS (
 SELECT c.id,c.event_hash,c.created_at,t.hospital_id FROM private_commitments c
 LEFT JOIN visit_documents d ON d.id=c.document_id LEFT JOIN visit_entries e ON e.id=c.entry_id
 JOIN op_tokens t ON t.id=coalesce(d.token_id,e.token_id)
 WHERE NOT EXISTS (SELECT 1 FROM private_proofs p WHERE p.record_id=c.id))
 SELECT id,event_hash FROM pending WHERE hospital_id=coalesce(${hospitalId ?? null}::uuid,
 (SELECT hospital_id FROM pending ORDER BY created_at,id LIMIT 1)) ORDER BY created_at,id LIMIT ${size()}`;
    await storeBatch(tx, chain, rows, 'private');
  });
}
export async function runAnchor(chain = chainClient(), hospitalId?: string) {
  if (!chain.address) return;
  await reserve(chain, hospitalId);
  await reserveConsent(chain, hospitalId);
  await reservePrivate(chain, hospitalId);
  const candidates = await db.blockchainAnchor.findMany({
    where: {
      network: chain.network,
      contractAddress: chain.address,
      status: { not: 'CONFIRMED' },
      retryAt: { lte: new Date() },
      OR: [
        { events: { some: { token: { hospitalId } } } },
        { consentProofs: { some: { record: { hospitalId } } } },
        {
          privateProofs: {
            some: {
              record: {
                OR: [
                  { document: { token: { hospitalId } } },
                  { entry: { token: { hospitalId } } },
                ],
              },
            },
          },
        },
      ],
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
      let receipt = await chain.read(a.batchId, a.transactionHash ?? undefined);
      if (receipt.root === ZeroHash) {
        // A known pending transaction must not be broadcast a second time.
        const state = a.transactionHash
          ? await chain.txState?.(a.transactionHash)
          : undefined;
        let known = a.transactionHash;
        if (
          !a.transactionHash ||
          state === 'failed' ||
          (state === 'missing' &&
            a.submittedAt &&
            Date.now() - a.submittedAt.getTime() > 120000)
        ) {
          const hash = await chain.submit(a.batchId, a.batchRoot);
          known = hash;
          await db.blockchainAnchor.updateMany({
            where: claim,
            data: {
              status: 'SUBMITTED',
              transactionHash: hash,
              submittedAt: new Date(),
            },
          });
        }
        receipt = await chain.read(a.batchId, known ?? undefined);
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
        (await db.queueEvent.count({ where: { batchId: null } })) >= size() ||
        (await db.consentRecord.count({ where: { proof: null } })) >= size() ||
        (await db.privateCommitment.count({ where: { proof: null } })) >= size()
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
  changes.on('consent', trigger);
  changes.on('commitment', trigger);
  const chart = () => void run();
  changes.on('chart', chart);
  return () => {
    changes.off('chart', chart);
    clearInterval(timer);
    changes.off('change', trigger);
    changes.off('consent', trigger);
    changes.off('commitment', trigger);
  };
}
