// Module gốc. `AppModule.register(config)` nhận AppConfig đã parse để main.ts và từng bộ test có cấu hình riêng.
// Module nghiệp vụ GĐ1 (auth, character, world, session...) được thêm vào `imports` ở các nhiệm vụ P1-18+.
import { type DynamicModule, Module, type ModuleMetadata } from '@nestjs/common';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import type { AppConfig } from './infra/config/app-config';
import { ConfigModule } from './infra/config/config.module';
import { AppLoggerModule } from './infra/logger/logger.module';
import { MailModule } from './infra/mail/mail.module';
import { PrismaModule } from './infra/prisma/prisma.module';
import { RedisModule } from './infra/redis/redis.module';
import { AuditModule } from './modules/audit/audit.module';
import { HealthModule } from './modules/health/health.module';

export type ModuleImports = NonNullable<ModuleMetadata['imports']>;

@Module({})
export class AppModule {
  static register(config: AppConfig, extraImports: ModuleImports = []): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        AppLoggerModule,
        PrismaModule,
        RedisModule,
        MailModule,
        RateLimitModule,
        AuditModule,
        HealthModule,
        ...extraImports,
      ],
    };
  }
}
