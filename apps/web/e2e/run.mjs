import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { URL } from 'node:url';
import process from 'node:process';
import { config } from 'dotenv';
const root = resolve(import.meta.dirname, '../../..'),
  require = createRequire(import.meta.url);
config({ path: resolve(root, '.env'), quiet: true });
const schema = 'e2e_' + randomUUID().replaceAll('-', ''),
  env = { ...process.env, E2E_SCHEMA: schema };
function run(args, cwd, overrides = {}) {
  const c = spawnSync(process.execPath, args, {
    cwd,
    env,
    stdio: 'inherit',
    ...overrides,
  });
  if (c.status !== 0) throw Error('Browser smoke check failed.');
}
try {
  run(['scripts/dev.mjs', '--e2e', '--reset'], root);
  run(
    [
      require.resolve('@playwright/test/cli'),
      'test',
      '--config',
      'e2e/playwright.config.ts',
    ],
    resolve(root, 'apps/web'),
  );
} catch {
  process.exitCode = 1;
} finally {
  const url = new URL(env.DATABASE_URL);
  url.searchParams.set('schema', schema);
  run(
    [
      require.resolve('prisma/build/index.js'),
      'db',
      'execute',
      '--stdin',
      '--schema',
      'apps/api/prisma/schema.prisma',
    ],
    root,
    {
      env: { ...env, DATABASE_URL: url.href },
      stdio: ['pipe', 'inherit', 'inherit'],
      input: `DROP SCHEMA IF EXISTS "${schema}" CASCADE;`,
    },
  );
}
