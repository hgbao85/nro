// `pnpm db:seed` → `prisma db seed` → `tsx prisma/seed.ts` (DATABASE.md mục 8.5, 11). Idempotent: chỉ upsert theo
// khoá tự nhiên, chạy lại bao nhiêu lần cũng không nhân đôi. Bot `bot001…` là `pnpm seed:bots` (M2), không ở đây.
// main() chỉ chạy khi file được gọi trực tiếp, nên file khác import TERMS_VERSION/seed* không kích hoạt seed.
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard'; // phải đứng đầu: chặn Prisma tự nạp .env
import { PrismaClient } from '@prisma/client';
import { loadEnvFileIfPresent } from '../src/infra/config/env-file';
import { loadConfig } from '../src/infra/config/load-config';
import { ADMIN_SEED_MESSAGES, seedAdmin } from './seeds/admin.seed';
import { seedAnnouncements } from './seeds/announcements.seed';
import { seedTerms } from './seeds/terms.seed';

export { ADMIN_EMAIL, ADMIN_USERNAME, seedAdmin } from './seeds/admin.seed';
export { buildSeedAnnouncements, SEED_ANNOUNCEMENT_IDS, seedAnnouncements } from './seeds/announcements.seed';
export { seedTerms, TERMS_VERSION } from './seeds/terms.seed';

/** Seed tối thiểu dùng chung với resetTestData() (DATABASE.md mục 8.6). */
export async function seedBaseline(prisma: PrismaClient, now = new Date()): Promise<void> {
  await seedTerms(prisma);
  await seedAnnouncements(prisma, now);
}

async function main(): Promise<void> {
  loadEnvFileIfPresent();
  const config = loadConfig(process.env);
  const prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: config.DATABASE_URL }));
  try {
    await seedBaseline(prisma);
    const admin = await seedAdmin(prisma, { nodeEnv: config.NODE_ENV, password: config.SEED_ADMIN_PASSWORD });
    const line = `[seed] ${ADMIN_SEED_MESSAGES[admin]}`;
    if (admin.startsWith('skipped_no') || admin.startsWith('skipped_invalid')) console.warn(line);
    else console.log(line);
    console.log('[seed] Xong: điều khoản, 3 thông báo.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('[seed] Lỗi:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
