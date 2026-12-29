import { z } from 'zod';
import { db } from '../../db';
import { eventHash } from '../../lib/canonical';
import { proofRoot } from '../../lib/merkle';
import { chainClient, confirmations } from '../../blockchain/chainClient';
import { missing } from '../hospitals/router';
import type { BlockchainAnchor, ConsentRecord } from '@prisma/client';
import { consentHash, openDecision } from '../consent/service';
import type { Chain } from '../../blockchain/chainClient';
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
  return verifyCommitment(
    e.id,
    hash,
    e.eventHash,
    e.anchor,
    e.merkleProof,
    chain,
  );
}

export async function verifyConsent(
  scope: Pick<
    ConsentRecord,
    'patientId' | 'hospitalId' | 'dependentId' | 'revision'
  >,
  chain = chainClient(),
) {
  const row = await db.consentRecord.findFirst({
    where: scope,
    include: { proof: { include: { anchor: true } } },
  });
  if (!row) throw missing();
  const hash = consentHash(row.envelope, row.createdAt);
  if (hash === row.eventHash) openDecision(row);
  const anchor = row.proof?.anchor ?? null;
  const { verdict, txHash, network, anchoredAt } = await verifyCommitment(
    row.id,
    hash,
    row.eventHash,
    anchor,
    row.proof?.merkleProof,
    chain,
  );
  const explorer = z
    .string()
    .url()
    .startsWith('https://')
    .safeParse(process.env.EXPLORER_URL);
  return {
    verdict,
    txHash,
    network,
    anchoredAt,
    explorer:
      explorer.success &&
      txHash &&
      network === chain.network &&
      anchor?.contractAddress === chain.address
        ? new URL(`/tx/${txHash}`, explorer.data).href
        : null,
  };
}

export async function verifyCommitment(
  eventId: string,
  hash: string,
  stored: string,
  a: BlockchainAnchor | null,
  merkleProof: unknown,
  chain: Chain,
) {
  const proof = z
    .array(z.string().regex(/^0x[0-9a-f]{64}$/))
    .safeParse(merkleProof);
  let current = hash;
  const steps = proof.data?.map((sibling) => ({
    sibling,
    parent: (current = proofRoot(current, [sibling])),
  }));
  const result = {
    steps,
    onChainRoot: null as string | null,
    eventId,
    hashMatches: hash === stored,
    proofValid:
      !!a && proof.success && proofRoot(hash, proof.data) === a.batchRoot,
    onChainRootMatches: false,
    batchId: a?.batchId ?? null,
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
    const receipt = await chain.read(a.batchId, a.transactionHash ?? undefined),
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
