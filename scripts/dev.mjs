import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { config, parse } from 'dotenv';
import { ContractFactory, JsonRpcProvider } from 'ethers';
import { localEnv } from './local-env.mjs';
const require = createRequire(import.meta.url),
  root = resolve(import.meta.dirname, '..');
process.chdir(root);
localEnv();
config({ quiet: true });
const reset = process.argv.includes('--reset'),
  test = process.argv.includes('--e2e');
const db = new URL(process.env.DATABASE_URL);
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1'].includes(db.hostname) ||
  db.pathname !== '/medichain'
)
  throw Error('Local development database required.');
if (test) {
  const schema = process.env.E2E_SCHEMA;
  if (!/^e2e_[a-f0-9]{32}$/.test(schema ?? ''))
    throw Error('Missing isolated E2E schema.');
  db.searchParams.set('schema', schema);
  process.env.DATABASE_URL = db.href;
  Object.assign(process.env, {
    PORT: '4400',
    WEB_PORT: '5174',
    VITE_API_URL: 'http://127.0.0.1:4400',
    CORS_ORIGIN: 'http://localhost:5174',
    QR_BASE_URL: 'http://localhost:5174',
    CHAIN_RPC_URL: 'http://127.0.0.1:18545',
    ANCHOR_INTERVAL_SECONDS: '3600',
  });
}
const rpcUrl = new URL(process.env.CHAIN_RPC_URL);
if (
  !['localhost', '127.0.0.1'].includes(rpcUrl.hostname) ||
  process.env.CHAIN_ID !== '31337'
)
  throw Error('Local Hardhat chain required.');
const children = new Set(),
  node = process.execPath;
function run(bin, args, cwd = root) {
  const c = spawnSync(bin, args, { cwd, stdio: 'inherit' });
  if (c.status !== 0) throw Error('Demo setup step failed.');
}
function start(args, cwd = root, quiet = false) {
  const child = spawn(node, args, { cwd, stdio: quiet ? 'ignore' : 'inherit' });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}
function stop() {
  for (const child of children) child.kill();
}
for (const sig of ['SIGTERM', 'SIGINT'])
  process.on(sig, () => {
    stop();
    process.exit(0);
  });
process.on('exit', stop);
const hardhat = require.resolve('hardhat/internal/cli/cli'),
  contracts = resolve(root, 'packages/contracts'),
  schema = 'apps/api/prisma/schema.prisma',
  prisma = require.resolve('prisma/build/index.js');
const rpc = new JsonRpcProvider(rpcUrl.href, 31337, {
  staticNetwork: true,
  cacheTimeout: -1,
});
async function ready() {
  try {
    return (await rpc.send('eth_chainId', [])) === '0x7a69';
  } catch {
    return false;
  }
}
try {
  run('docker', ['compose', 'up', '-d', '--wait', 'postgres']);
  const generated = resolve(root, 'node_modules/.prisma/client/schema.prisma');
  const schemaText = (p) =>
    readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim();
  if (!existsSync(generated) || schemaText(generated) !== schemaText(schema))
    run(node, [prisma, 'generate', '--schema', schema]);
  run(node, [
    prisma,
    'migrate',
    ...(reset
      ? ['reset', '--force', '--skip-seed', '--skip-generate']
      : ['deploy']),
    '--schema',
    schema,
  ]);
  run(node, [require.resolve('tsx/cli'), 'apps/api/prisma/seed.ts']);
  run(node, ['scripts/runtime-role.mjs']);
  config({ quiet: true });
  if (test) {
    const app = new URL(process.env.APP_DATABASE_URL);
    app.searchParams.set('schema', process.env.E2E_SCHEMA);
    process.env.APP_DATABASE_URL = app.href;
  }
  run(node, [hardhat, 'compile'], contracts);
  if (!(await ready())) {
    const child = start(
      [hardhat, 'node', '--hostname', '127.0.0.1', '--port', rpcUrl.port],
      contracts,
      true,
    );
    for (let i = 0; i < 120 && !(await ready()); i++) {
      if (child.exitCode !== null) throw Error('RPC port unavailable.');
      await delay(250);
    }
    if (!(await ready())) throw Error('Local chain did not start.');
  }
  const chainFile = resolve(root, 'apps/api/.env.chain');
  let address =
    !reset && !test && existsSync(chainFile)
      ? parse(readFileSync(chainFile)).AUDIT_CONTRACT_ADDRESS
      : '';
  if (!address || (await rpc.getCode(address)) === '0x') {
    const artifact = JSON.parse(
      readFileSync(
        resolve(
          contracts,
          'artifacts/contracts/OPQueueAudit.sol/OPQueueAudit.json',
        ),
        'utf8',
      ),
    );
    const c = await new ContractFactory(
      artifact.abi,
      artifact.bytecode,
      await rpc.getSigner(0),
    ).deploy();
    await c.waitForDeployment();
    address = await c.getAddress();
    if (!test)
      writeFileSync(chainFile, `AUDIT_CONTRACT_ADDRESS=${address}\n`, {
        mode: 0o600,
      });
  }
  process.env.AUDIT_CONTRACT_ADDRESS = address;
  if (reset) {
    process.stdout.write(
      'Local demo database reseeded and contract deployed.\n',
    );
  } else {
    process.env.DATABASE_URL = process.env.APP_DATABASE_URL;
    delete process.env.POSTGRES_PASSWORD;
    const api = start(
      ['--import', 'tsx', 'src/index.ts'],
      resolve(root, 'apps/api'),
    );
    const web = start(
      [resolve(root, 'node_modules/vite/bin/vite.js'),...(test&&process.env.OP_MEASURE==='1'?['preview','--port','5174','--host','localhost','--strictPort']:[])],
      resolve(root, 'apps/web'),
    );
    process.stdout.write(`MediChain OP: ${process.env.CORS_ORIGIN}\n`);
    await Promise.race(
      [api, web].map((p) => new Promise((resolve) => p.once('exit', resolve))),
    );
    throw Error('Demo service exited.');
  }
} catch {
  process.stderr.write(
    'Demo startup failed. Check database, RPC and HTTP ports.\n',
  );
  process.exitCode = 1;
} finally {
  rpc.destroy();
  stop();
}
