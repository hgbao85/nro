import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Unit test server (*.spec.ts cạnh code). SWC để giữ decorator metadata của NestJS.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts', 'prisma/**/*.spec.ts'],
    environment: 'node',
    passWithNoTests: true,
    // Chặn Prisma tự nạp apps/server/.env vào worker; xem src/infra/prisma/prisma-dotenv-guard.ts
    setupFiles: ['src/infra/prisma/prisma-dotenv-guard.ts'],
  },
});
