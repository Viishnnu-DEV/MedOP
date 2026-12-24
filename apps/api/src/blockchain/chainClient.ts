import {
  Contract,
  JsonRpcProvider,
  Wallet,
  ZeroHash,
  FetchRequest,
} from 'ethers';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import '../config';
if (!process.env.CHAIN_ID || process.env.CHAIN_ID === '31337')
  config({
    path: resolve(__dirname, '../../.env.chain'),
    quiet: true,
    override: !process.env.AUDIT_CONTRACT_ADDRESS,
  });
export type Commitment = {
  root: string;
  timestamp: number;
  transactionHash: string | null;
  confirmations: number;
};
export interface Chain {
  address: string;
  network: string;
  read(batch: string, txHash?: string): Promise<Commitment>;
  submit(batch: string, root: string): Promise<string>;
  txState?(hash: string): Promise<'pending' | 'failed' | 'missing'>;
}
const abi = [
  'function getAnchor(bytes32) view returns(bytes32,uint256,address)',
  'function anchorBatch(bytes32,bytes32)',
  'event BatchAnchored(bytes32 indexed batchId,bytes32 root,address indexed submittedBy,uint256 timestamp)',
];
export const confirmations = () =>
  Math.max(
    1,
    Number(
      process.env.ANCHOR_CONFIRMATIONS ??
        (process.env.CHAIN_ID === '31337' ? 1 : 2),
    ),
  );
function provider() {
  const url = new FetchRequest(
    process.env.CHAIN_RPC_URL ?? 'http://127.0.0.1:8545',
  );
  url.timeout = 5000;
  return new JsonRpcProvider(url, Number(process.env.CHAIN_ID ?? 31337), {
    staticNetwork: true,
    cacheTimeout: -1,
  });
}
export function chainClient(): Chain {
  const address = process.env.AUDIT_CONTRACT_ADDRESS ?? '',
    network = process.env.CHAIN_NETWORK_NAME ?? 'hardhat-local';
  const connect = async () => {
    const rpc = provider();
    try {
      if (
        BigInt(await rpc.send('eth_chainId', [])) !==
        BigInt(process.env.CHAIN_ID ?? 31337)
      )
        throw Error('Wrong network');
      return { rpc, c: new Contract(address, abi, rpc) };
    } catch (error) {
      rpc.destroy();
      throw error;
    }
  };
  return {
    address,
    network,
    async read(batch, txHash) {
      const { rpc, c } = await connect();
      try {
        const [root, ts] = await c.getFunction('getAnchor')(batch);
        if (root === ZeroHash)
          return {
            root,
            timestamp: 0,
            transactionHash: null,
            confirmations: 0,
          };
        const receipt = txHash ? await rpc.getTransactionReceipt(txHash) : null;
        const from =
          receipt?.blockNumber ??
          Number(process.env.AUDIT_DEPLOYMENT_BLOCK ?? 0);
        const [log] = await c.queryFilter(
          c.getEvent('BatchAnchored')(batch),
          from,
          receipt?.blockNumber ?? 'latest',
        );
        if (!log) throw Error('Missing receipt.');
        return {
          root,
          timestamp: Number(ts),
          transactionHash: log.transactionHash,
          confirmations: (await rpc.getBlockNumber()) - log.blockNumber + 1,
        };
      } finally {
        rpc.destroy();
      }
    },
    async txState(hash) {
      const { rpc } = await connect();
      try {
        const receipt = await rpc.getTransactionReceipt(hash);
        if (receipt?.status === 0) return 'failed';
        return !receipt && !(await rpc.getTransaction(hash))
          ? 'missing'
          : 'pending';
      } finally {
        rpc.destroy();
      }
    },
    async submit(batch, root) {
      const { rpc, c } = await connect();
      try {
        const key = process.env.ANCHOR_SIGNER_PRIVATE_KEY;
        const local =
          process.env.NODE_ENV !== 'production' &&
          process.env.CHAIN_ID === '31337' &&
          ['127.0.0.1', 'localhost'].includes(
            new URL(process.env.CHAIN_RPC_URL!).hostname,
          );
        const signer = key
          ? new Wallet(key, rpc)
          : local
            ? await rpc.getSigner(0)
            : null;
        if (!signer) throw Error('Signer unavailable.');
        return (await c.connect(signer).getFunction('anchorBatch')(batch, root))
          .hash as string;
      } finally {
        rpc.destroy();
      }
    },
  };
}
