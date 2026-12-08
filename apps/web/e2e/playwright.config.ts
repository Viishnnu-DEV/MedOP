import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const localChrome =
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export default defineConfig({
  testDir: '.',
  testMatch: 'smoke.spec.ts',
  workers: 1,
  timeout: 90000,
  use: {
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
