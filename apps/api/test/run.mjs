import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import process, { env, execPath } from 'node:process';
import { URL } from 'node:url';
import { createRequire } from 'node:module';
import { config } from 'dotenv';
const __dirname = import.meta.dirname;
const require = createRequire(import.meta.url);
config({ path: resolve(__dirname, '../../../.env'), quiet: true });
const url = new URL(env.DATABASE_URL);
const schema = 'test_' + randomUUID().replaceAll('-', '');
url.searchParams.set('schema', schema);
const root = resolve(__dirname, '../../..');
const opts = {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...env,
    DATABASE_URL: url.href,
    APP_DATABASE_URL: url.href,
    NODE_ENV: 'test',
  },
};
const prisma = require.resolve('prisma/build/index.js');
function run(file, args, overrides = {}) {
  const child = spawnSync(execPath, [file, ...args], { ...opts, ...overrides });
  if (child.status !== 0) throw Error('Test database command failed.');
}
try {
  run(prisma, [
    'migrate',
    'deploy',
    '--schema',
    'apps/api/prisma/schema.prisma',
  ]);
  run(require.resolve('tsx/cli'), ['apps/api/prisma/seed.ts']);
  run(resolve(root, 'node_modules/vitest/vitest.mjs'), ['run'], {
    cwd: resolve(__dirname, '..'),
  });
} catch {
  process.exitCode = 1;
} finally {
  run(
    prisma,
    ['db', 'execute', '--stdin', '--schema', 'apps/api/prisma/schema.prisma'],
    {
      input: `DROP SCHEMA "${schema}" CASCADE;`,
      stdio: ['pipe', 'inherit', 'inherit'],
    },
  );
}
