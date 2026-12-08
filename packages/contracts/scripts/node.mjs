import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import process from 'node:process';
const require = createRequire(import.meta.url);
// The stock node prints development keys. Do not forward or persist its output.
const child = spawn(
  process.execPath,
  [
    require.resolve('hardhat/internal/cli/cli'),
    'node',
    '--hostname',
    '127.0.0.1',
  ],
  { stdio: 'ignore' },
);
process.stdout.write('Starting local Hardhat RPC on 127.0.0.1:8545\n');
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => child.kill());
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
