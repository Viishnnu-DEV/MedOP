import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
const cardDir = mkdtempSync(resolve(tmpdir(), 'op-synthetic-cards-'));
function browser(phase) {
  run(
    [
      require.resolve('@playwright/test/cli'),
      'test',
      '--config',
      'e2e/playwright.config.ts',
    ],
    resolve(root, 'apps/web'),
    { env: { ...env, CARD_PHASE: phase, CARD_DIR: cardDir } },
  );
}
try {
  run(['scripts/dev.mjs', '--e2e', '--reset'], root);
  if (!env.CARDS_ONLY) browser('');
  if (env.OP_MEASURE !== '1' && env.ONE_ONLY !== '1') {
    // Separate Playwright sessions restart Express, Vite and Hardhat. Both
    // runs use the same isolated Postgres schema and the printed QR images.
    browser('create');
    browser('return');
  }
} catch {
  process.exitCode = 1;
} finally {
  rmSync(cardDir, { recursive: true, force: true });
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
