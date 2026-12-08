import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const secret = () => randomBytes(32).toString('hex');
export function localEnv() {
  const path = resolve(root, '.env');
  if (!existsSync(path)) {
    const template = readFileSync(resolve(root, '.env.example'), 'utf8');
    writeFileSync(
      path,
      template
        .replaceAll('replace-local-password', secret())
        .replace('replace-runtime-password', secret())
        .replace('replace-access-secret', secret())
        .replace('replace-refresh-secret', secret()),
      { mode: 0o600, flag: 'wx' },
    );
  }
}
