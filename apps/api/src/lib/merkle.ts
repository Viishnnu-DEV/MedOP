import { concat, keccak256 } from 'ethers';
const pair = (a: string, b: string) => keccak256(concat([a, b].sort()));
export function merkle(leaves: string[]) {
  if (!leaves.length) throw Error('Empty tree.');
  const levels = [leaves.slice()];
  while (levels.at(-1)!.length > 1) {
    const prev = levels.at(-1)!,
      next: string[] = [];
    for (let i = 0; i < prev.length; i += 2)
      next.push(prev[i + 1] ? pair(prev[i]!, prev[i + 1]!) : prev[i]!);
    levels.push(next);
  }
  return {
    root: levels.at(-1)![0]!,
    proofs: leaves.map((_, i) => {
      const proof: string[] = [];
      for (const level of levels.slice(0, -1)) {
        const other = level[i ^ 1];
        if (other) proof.push(other);
        i = Math.floor(i / 2);
      }
      return proof;
    }),
  };
}
export const proofRoot = (leaf: string, siblings: string[]) =>
  siblings.reduce(pair, leaf);
