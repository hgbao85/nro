// `pnpm seed:bots` → `tsx prisma/seed-bots.ts` (P1-25; DATABASE.md mục 11.3; D-20, D-46). Tạo `bot001…botNNN`
// (SEED_BOT_COUNT 1..999, mặc định 20), mỗi tài khoản 1 nhân vật `BotNNN`, mật khẩu từ SEED_BOT_PASSWORD.
// Thiếu mật khẩu hoặc NODE_ENV=production → thoát mã 1 kèm lỗi. Chạy lại không tạo trùng.
// main() chỉ chạy khi file được gọi trực tiếp (giống seed.ts), nên test import được các hàm mà không kích hoạt seed.
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard'; // phải đứng đầu: chặn Prisma tự nạp .env
import { PrismaClient } from '@prisma/client';
import { loadEnvFileIfPresent } from '../src/infra/config/env-file';
import { loadConfig } from '../src/infra/config/load-config';
import { hashPassword } from '../src/modules/auth/password-hasher';
import { assertBotSeedAllowed, requireBotPassword, seedBots } from './seeds/bots.seed';

async function main(): Promise<void> {
  loadEnvFileIfPresent(); // NODE_ENV=test thì không nạp `.env` (AR-21)
  assertBotSeedAllowed(process.env.NODE_ENV?.trim());
  const config = loadConfig(process.env);
  const password = requireBotPassword(config.SEED_BOT_PASSWORD);
  const prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: config.DATABASE_URL }));
  try {
    const passwordHash = await hashPassword(password); // một hash argon2id dùng chung cho mọi bot (chỉ dev)
    const result = await seedBots(prisma, { count: config.SEED_BOT_COUNT, passwordHash });
    const last = String(config.SEED_BOT_COUNT).padStart(3, '0');
    console.log(
      `[seed:bots] Xong bot001…bot${last}: tạo ${result.createdAccounts} tài khoản, cập nhật ${result.updatedAccounts}, ` +
        `tạo ${result.createdCharacters} nhân vật.`,
    );
    if (result.skippedUsernames.length > 0) {
      console.warn(`[seed:bots] Cảnh báo: bỏ qua tài khoản không phải bot: ${result.skippedUsernames.join(', ')}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    // BotSeedConfigError và ConfigError chỉ chứa TÊN biến; không in giá trị env nào.
    console.error('[seed:bots] Lỗi:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
