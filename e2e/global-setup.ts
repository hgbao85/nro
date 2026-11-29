// globalSetup của Playwright (D-04, ROADMAP P1-52, DATABASE.md mục 8.6): `prisma migrate deploy` rồi resetTestData()
// trên dragonworld_test + Redis /1 — đúng hàm dùng chung với Vitest integration, một lần mỗi lượt Playwright.
// Playwright bật webServer trước globalSetup; hàm reset chạy được khi server e2e đã bật (chưa có client nào kết nối).
import { createRequire } from 'node:module';

// Code server là CommonJS (TS): từ file ESM này, `import` tĩnh không qua được bộ biên dịch của Playwright,
// nên nạp bằng require của Playwright. Guard phải được nạp ĐẦU TIÊN: chặn Prisma tự nạp apps/server/.env (AR-21).
const loadServerModule = createRequire(import.meta.url);
loadServerModule('../apps/server/src/infra/prisma/prisma-dotenv-guard');

export default async function globalSetup(): Promise<void> {
  const { resetTestData } = loadServerModule(
    '../apps/server/test/support/reset-test-data',
  ) as typeof import('../apps/server/test/support/reset-test-data');
  await resetTestData({ migrate: true });
}
