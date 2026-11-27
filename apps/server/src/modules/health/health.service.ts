// Kiểm DB (`SELECT 1`) và Redis (`PING`) song song, mỗi lệnh timeout 1 s (ARCHITECTURE.md mục 16.2).
import type { HealthResponse } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { withTimeout } from '../../common/utils/with-timeout';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';

export const HEALTH_CHECK_TIMEOUT_MS = 1000;

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  async check(): Promise<HealthResponse> {
    const [dbUp, redisUp] = await Promise.all([this.pingDb(), this.redis.ping(HEALTH_CHECK_TIMEOUT_MS)]);
    const state = (up: boolean): HealthResponse['db'] => (up ? 'up' : 'down');
    return {
      status: dbUp && redisUp ? 'ok' : 'degraded',
      db: state(dbUp),
      redis: state(redisUp),
      uptimeSec: Math.floor(process.uptime()),
      version: this.config.APP_VERSION,
    };
  }

  private async pingDb(): Promise<boolean> {
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, HEALTH_CHECK_TIMEOUT_MS);
      return true;
    } catch {
      return false;
    }
  }
}
