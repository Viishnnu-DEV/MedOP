import { z } from 'zod';
import { db } from '../../db';
import { eventHash } from '../../lib/canonical';
import { proofRoot } from '../../lib/merkle';
import { chainClient, confirmations } from '../../blockchain/chainClient';
import { missing } from '../hospitals/router';
export async function verify(
  id: string,
  hospitalId: string,
  chain = chainClient(),
) {
  const e = await db.queueEvent.findFirst({
    where: { id, token: { hospitalId } },
    include: {
      anchor: true,
      token: {
        select: {
          publicRef: true,
          department: { select: { publicRef: true } },
        },
      },
    },
  });
  if (!e) throw missing();
  const hash = eventHash({
    eventId: e.id,
    eventType: e.eventType,
    tokenRef: e.token.publicRef,
    deptRef: e.token.department.publicRef,
    oldStatus: e.oldStatus,
    newStatus: e.newStatus,
    occurredAt: e.createdAt,
  });
  const a = e.anchor,
    proof = z
      .array(z.string().regex(/^0x[0-9a-f]{64}$/))
      .safeParse(e.merkleProof);
  let current = hash;
  const steps = proof.data?.map((sibling) => ({
    sibling,
    parent: (current = proofRoot(current, [sibling])),
  }));
  const result = {
    steps,
    onChainRoot: null as string | null,
    eventId: id,
    hashMatches: hash === e.eventHash,
    proofValid:
      !!a && proof.success && proofRoot(hash, proof.data) === a.batchRoot,
    onChainRootMatches: false,
    batchId: e.batchId,
    txHash: a?.transactionHash,
    network: a?.network,
    anchoredAt: a?.confirmedAt,
    eventHash: hash,
    proof: proof.data,
    root: a?.batchRoot,
  };
  if (!result.hashMatches || (a && !result.proofValid))
    return { ...result, verdict: 'MISMATCH' };
  if (!a || a.status !== 'CONFIRMED')
    return { ...result, verdict: 'PENDING_ANCHOR' };
  try {
    if (chain.address !== a.contractAddress || chain.network !== a.network)
      throw Error('Network unavailable');
    const receipt = await chain.read(a.batchId),
      onChainRootMatches = receipt.root === a.batchRoot;
    return {
      ...result,
      onChainRoot: receipt.root,
      onChainRootMatches,
      verdict: !onChainRootMatches
        ? 'MISMATCH'
        : receipt.confirmations < confirmations()
          ? 'PENDING_ANCHOR'
          : 'VERIFIED',
    };
  } catch {
    return { ...result, verdict: 'CHAIN_UNAVAILABLE' };
  }
}
