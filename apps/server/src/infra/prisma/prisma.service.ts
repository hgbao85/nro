// Một PrismaClient cho cả tiến trình (ARCHITECTURE.md mục 5; DATABASE.md mục 12.2).
// Hash mật khẩu/token bị `omit` toàn cục; chỉ AuthService bật lại bằng `omit: { passwordHash: false }`.
import { restoreEnv, snapshotEnv } from './prisma-dotenv-guard'; // trước @prisma/client (xem file guard)
import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { type AppConfig, InjectConfig } from '../config/app-config';

export const PRISMA_GLOBAL_OMIT = {
  account: { passwordHash: true },
  authSession: { refreshTokenHash: true },
  passwordResetToken: { tokenHash: true },
} as const;

type PrismaServiceOptions = { datasourceUrl: string; omit: typeof PRISMA_GLOBAL_OMIT };

@Injectable()
export class PrismaService extends PrismaClient<PrismaServiceOptions> implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('PrismaService');

  constructor(@InjectConfig() config: AppConfig) {
    // new PrismaClient() nạp lại apps/server/.env vào process.env: trả env về như trước (prisma-dotenv-guard.ts).
    const envBefore = snapshotEnv();
    super({ datasourceUrl: config.DATABASE_URL, omit: PRISMA_GLOBAL_OMIT });
    restoreEnv(envBefore);
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
    } catch (err) {
      // Không chặn khởi động: Prisma tự kết nối lại ở truy vấn kế tiếp; /health báo db 'down' (D-19, TC-P1-NET-06).
      this.logger.warn({ msg: 'db.unavailable', error: err instanceof Error ? err.name : 'unknown' });
    }
  }

  // onApplicationShutdown (không phải onModuleDestroy): chạy sau beforeApplicationShutdown, nơi AuditService và
  // PersistenceService (P1-33) xả các lệnh ghi còn dở.
  async onApplicationShutdown(): Promise<void> {
    try {
      await this.$disconnect();
    } catch (err) {
      // DB không tới được lúc tắt (lần kết nối dở dang bị reject): không chặn quy trình tắt.
      this.logger.warn({ msg: 'db.disconnect_failed', error: err instanceof Error ? err.name : 'unknown' });
    }
  }
}
