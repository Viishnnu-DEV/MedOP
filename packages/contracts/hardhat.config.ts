import '@nomicfoundation/hardhat-ethers';
import '@nomicfoundation/hardhat-chai-matchers';
import { subtask, type HardhatUserConfig } from 'hardhat/config';
import { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } from 'hardhat/builtin-tasks/task-names';
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(
  async ({ solcVersion }, _hre, runSuper) => {
    if (solcVersion !== '0.8.20') return runSuper();
    return {
      compilerPath: require.resolve('solc/soljson.js'),
      isSolcJs: true,
      version: solcVersion,
      longVersion: '0.8.20+commit.a1b79de6',
    };
  },
);
const config: HardhatUserConfig = {
  solidity: '0.8.20',
  networks: {
    localhost: { url: 'http://127.0.0.1:8545', chainId: 31337 },
    amoy: {
      chainId: 80002,
      url: process.env.AMOY_RPC_URL || 'https://polygon-amoy.drpc.org',
      accounts: process.env.AMOY_DEPLOYER_KEY
        ? [process.env.AMOY_DEPLOYER_KEY]
        : [],
    },
    sepolia: {
      chainId: 11155111,
      url: process.env.SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com',
      accounts: process.env.SEPOLIA_DEPLOYER_KEY
        ? [process.env.SEPOLIA_DEPLOYER_KEY]
        : [],
    },
  },
};
export default config;
