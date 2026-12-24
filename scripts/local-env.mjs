import {
  readFileSync,
  writeFileSync,
  existsSync,
  appendFileSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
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
        .replace('replace-refresh-secret', secret())
        .replace('replace-consent-key', secret()),
      { mode: 0o600, flag: 'wx' },
    );
  } else if (
    !process.env.CONSENT_KEY &&
    !/^\s*CONSENT_KEY\s*=/m.test(readFileSync(path, 'utf8'))
  ) {
    if (process.env.NODE_ENV === 'production')
      throw Error('Configure CONSENT_KEY.');
    appendFileSync(path, `\nCONSENT_KEY=${secret()}\n`);
  }
}
