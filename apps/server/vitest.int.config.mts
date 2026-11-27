import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Integration test (test/*.int-spec.ts) trên DB dragonworld_test + Redis DB 1 (D-04, AR-21).
// Chạy tuần tự vì các file dùng chung DB/Redis test.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.int-spec.ts'],
    environment: 'node',
    env: { NODE_ENV: 'test' },
    globalSetup: ['test/global-setup.ts'],
    // Chặn Prisma tự nạp apps/server/.env vào worker (AR-21); xem src/infra/prisma/prisma-dotenv-guard.ts
    setupFiles: ['src/infra/prisma/prisma-dotenv-guard.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
