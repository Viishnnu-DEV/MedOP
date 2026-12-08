import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { URL } from 'node:url';
import process from 'node:process';
config({ quiet: true });
const url = new URL(process.env.DATABASE_URL);
if (
  !['127.0.0.1', 'localhost'].includes(url.hostname) ||
  url.pathname !== '/medichain' ||
  process.env.NODE_ENV === 'production'
)
  throw Error('Local demo database required.');
let runtime = process.env.APP_DATABASE_URL;
if (!runtime) {
  const app = new URL(url);
  app.username = 'medichain_app';
  app.password = randomBytes(32).toString('hex');
  runtime = app.href;
  appendFileSync('.env', `\nAPP_DATABASE_URL=${runtime}\n`);
}
const app = new URL(runtime);
if (
  app.username !== 'medichain_app' ||
  app.host !== url.host ||
  app.pathname !== url.pathname
)
  throw Error('Invalid local runtime login.');
const db = new PrismaClient();
try {
  // A transaction-local setting binds the password; the DO block quotes it with %L.
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('medichain.bootstrap_password',${decodeURIComponent(app.password)},true)`;
    await tx.$executeRaw`DO $$ BEGIN
      IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='medichain_app') THEN CREATE ROLE medichain_app LOGIN; END IF;
      EXECUTE format('ALTER ROLE medichain_app PASSWORD %L',current_setting('medichain.bootstrap_password'));
      GRANT medichain_runtime TO medichain_app;
    END $$`;
  });
} catch {
  process.stderr.write('Runtime role setup failed.\n');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
