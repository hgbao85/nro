// resetTestData() — dùng chung cho Vitest integration (trước mỗi file) và Playwright `e2e/global-setup.ts`
// (DATABASE.md mục 8.6). Chỉ đụng DB `*_test` và Redis DB 1; không bao giờ chạy `prisma migrate reset`.
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import { seedBaseline } from '../../prisma/seed';
import { withPrismaEnvGuard } from '../../src/infra/prisma/prisma-dotenv-guard';
import { assertTestDatabaseUrl, assertTestRedisUrl, resolveTestTargets, type TestTargets } from './test-targets';

export const SERVER_ROOT = path.resolve(__dirname, '..', '..');

export interface ResetTestDataOptions {
  /** Chạy `prisma migrate deploy` trước (một lần mỗi lượt test, ở global setup). */
  migrate?: boolean;
  targets?: TestTargets;
}

/** `prisma migrate deploy` lên DB test (không phá dữ liệu). Lỗi → throw kèm phần cuối output của Prisma. */
export function migrateTestDatabase(databaseUrl: string): void {
  assertTestDatabaseUrl(databaseUrl);
  const prismaCli = require.resolve('prisma/build/index.js', { paths: [SERVER_ROOT] });
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: SERVER_ROOT,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    });
  } catch (err) {
    const output = err instanceof Error && 'stderr' in err ? String(err.stderr) : String(err);
    throw new Error(`prisma migrate deploy thất bại (Docker đã chạy chưa?):\n${output.slice(-2000)}`);
  }
}

async function truncateAll(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const list = rows.map((r) => `"public"."${r.tablename.replace(/"/g, '""')}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

async function flushTestRedis(redisUrl: string): Promise<void> {
  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    retryStrategy: () => null,
  });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
}

export async function resetTestData(options: ResetTestDataOptions = {}): Promise<void> {
  const targets = options.targets ?? resolveTestTargets();
  assertTestDatabaseUrl(targets.databaseUrl);
  assertTestRedisUrl(targets.redisUrl);
  if (options.migrate === true) migrateTestDatabase(targets.databaseUrl);

  const prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: targets.databaseUrl }));
  try {
    await truncateAll(prisma);
    await seedBaseline(prisma);
  } finally {
    await prisma.$disconnect();
  }
  await flushTestRedis(targets.redisUrl);
}
