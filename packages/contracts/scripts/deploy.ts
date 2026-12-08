import { ethers } from 'hardhat';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
async function main() {
  const c = await ethers.deployContract('OPQueueAudit');
  await c.waitForDeployment();
  const output = `AUDIT_CONTRACT_ADDRESS=${await c.getAddress()}\n`;
  writeFileSync(resolve(__dirname, '../../../apps/api/.env.chain'), output, {
    mode: 0o600,
  });
  process.stdout.write(output);
}
main().catch(() => {
  process.stderr.write('Contract deployment failed.\n');
  process.exitCode = 1;
});
