import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    // Each integration worker opens a real Prisma connection pool; keep the
    // 50-request test concurrent without competing pools from other suites.
    fileParallelism: false,
    testTimeout: 15000,
  },
});
