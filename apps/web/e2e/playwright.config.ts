import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const localChrome =
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export default defineConfig({
  testDir: '.',
  testMatch:
    process.env.OP_MEASURE === '1'
      ? 'measure.spec.ts'
      : process.env.ONE_ONLY === '1'
        ? 'z-one.spec.ts'
        : ['smoke.spec.ts', 'z-one.spec.ts'],
  workers: 1,
  timeout: 180000,
  use: {
    actionTimeout: 20000,
    baseURL: 'http://localhost:5174',
    viewport: { width: 390, height: 844 },
    trace: 'off',
    screenshot: 'off',
    launchOptions: {
      executablePath:
        process.platform === 'win32' && existsSync(localChrome)
          ? localChrome
          : undefined,
    },
  },
  webServer: {
    command: 'node ../../scripts/dev.mjs --e2e',
    cwd: __dirname + '/..',
    url: 'http://localhost:5174/api/health',
    timeout: 180000,
    reuseExistingServer: false,
  },
});
