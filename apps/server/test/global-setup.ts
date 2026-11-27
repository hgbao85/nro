// globalSetup của Vitest integration (`pnpm test:e2e`, D-04): một lần mỗi lượt — kiểm đích test,
// `prisma migrate deploy` lên dragonworld_test rồi reset dữ liệu + Redis DB 1 (DATABASE.md mục 8.6).
import '../src/infra/prisma/prisma-dotenv-guard'; // phải đứng đầu: chặn Prisma tự nạp .env của dev (AR-21)
import { resetTestData } from './support/reset-test-data';

export default async function setup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  await resetTestData({ migrate: true });
}
