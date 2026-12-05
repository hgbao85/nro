// Module gốc. `AppModule.register(config)` nhận AppConfig đã parse để main.ts và từng bộ test có cấu hình riêng.
// Module nghiệp vụ GĐ1: M2 có events, auth, server-status, character; module game của M3 (map, movement, world, session,
// dev-tools khi DEV_TOOLS) do `game-modules.ts` liệt kê và app.factory.ts truyền vào `extraImports`; chat thêm ở M4.
import { type DynamicModule, Module, type ModuleMetadata } from '@nestjs/common';
import { EventsModule } from './common/events/events.module';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import type { AppConfig } from './infra/config/app-config';
import { ConfigModule } from './infra/config/config.module';
import { AppLoggerModule } from './infra/logger/logger.module';
import { MailModule } from './infra/mail/mail.module';
import { PrismaModule } from './infra/prisma/prisma.module';
import { RedisModule } from './infra/redis/redis.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CharacterModule } from './modules/character/character.module';
import { HealthModule } from './modules/health/health.module';
import { ServerStatusModule } from './modules/server-status/server-status.module';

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
        EventsModule,
        HealthModule,
        ServerStatusModule,
        AuthModule,
        CharacterModule,
        ...extraImports,
      ],
    };
  }
}
