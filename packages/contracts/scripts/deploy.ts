import { ethers, network } from 'hardhat';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
async function main() {
  const expected = network.name === 'amoy' ? 80002n : 31337n;
  if ((await ethers.provider.getNetwork()).chainId !== expected)
    throw Error('Unexpected network');
  const c = await ethers.deployContract('OPQueueAudit');
  await c.waitForDeployment();
  const block = await c.deploymentTransaction()?.wait();
  if (!block) throw Error('Missing deployment receipt');
  const output = `AUDIT_CONTRACT_ADDRESS=${await c.getAddress()}\nAUDIT_DEPLOYMENT_BLOCK=${block.blockNumber}\n`;
  if (network.name === 'localhost')
    writeFileSync(resolve(__dirname, '../../../apps/api/.env.chain'), output, {
      mode: 0o600,
    });
  process.stdout.write(output);
}
main().catch(() => {
  process.stderr.write('Contract deployment failed.\n');
  process.exitCode = 1;
});
