import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
test('measure mobile production preview', () => {
  execFileSync(process.execPath, ['e2e/measure.mjs'], { stdio: 'inherit' });
});
