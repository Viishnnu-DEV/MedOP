import { id } from 'ethers';
import type {
  VisitDocument,
  PrivateCommitment,
  PrivateProof,
  BlockchainAnchor,
} from '@prisma/client';
import { verifyCommitment } from './service';
import { chainClient } from '../../blockchain/chainClient';

// Bind the randomized authenticated ciphertext, never a guessable plaintext digest.
export const documentHash = (d: Pick<VisitDocument, 'metadata' | 'envelope'>) =>
  id(JSON.stringify([4, 'DOCUMENT', d.metadata, d.envelope]));
export const signatureHash = (digest: string, envelope: string) =>
  id(JSON.stringify([4, 'SIGNED_NOTES', digest, envelope]));

type RecordWithProof = PrivateCommitment & {
  proof: (PrivateProof & { anchor: BlockchainAnchor }) | null;
};
export async function privateVerdict(
  row: RecordWithProof,
  hash: string,
  chain = chainClient(),
) {
  const {
    verdict,
    root,
    onChainRoot,
    network,
    txHash,
    proof,
    eventHash,
    anchoredAt,
  } = await verifyCommitment(
    row.id,
    hash,
    row.eventHash,
    row.proof?.anchor ?? null,
    row.proof?.merkleProof,
    chain,
  );
  return {
    verdict,
    root,
    onChainRoot,
    network,
    txHash,
    proof,
    eventHash,
    anchoredAt,
  };
}
