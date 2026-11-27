// Đếm một lượt theo luật và ném lỗi chuẩn (429 + Retry-After, hoặc 503 khi Redis không sẵn sàng — fail-closed, A-51).
import { Injectable, Logger } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { RedisService } from '../../infra/redis/redis.service';
import { AppError } from '../errors/app-error';
import { describeError } from '../utils/describe-error';
import { clientIp } from '../http/client-ip';
import type { AppRequest } from '../http/app-request';
import { type RateLimitRule, SCOPE_PATTERN } from './rate-limit.types';

export const rateLimitKey = (scope: string, key: string): string => `rl:${scope}:${key}`;

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger('RateLimitService');

  constructor(
    private readonly redis: RedisService,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  /** Một lượt cho `scope:key`; vượt ngưỡng → AppError RATE_LIMITED kèm retryAfterSec ≥ 1. */
  async consume(scope: string, key: string, limit: number, windowMs: number): Promise<void> {
    if (!SCOPE_PATTERN.test(scope)) throw new Error(`rate limit scope không hợp lệ: ${scope}`);
    if (!this.redis.isReady) throw AppError.serviceUnavailable();
    let result;
    try {
      result = await this.redis.slidingWindow(rateLimitKey(scope, key), limit, windowMs);
    } catch (err) {
      this.logger.warn({ msg: 'rate_limit.redis_error', scope, error: describeError(err) });
      throw AppError.serviceUnavailable();
    }
    if (!result.allowed) throw AppError.rateLimited(Math.max(1, Math.ceil(result.retryAfterMs / 1000)));
  }

  /** Áp một luật lên request; luật có key trả undefined thì bỏ qua. */
  async apply(rule: RateLimitRule, req: AppRequest): Promise<void> {
    const key = this.resolveKey(rule, req);
    if (key === undefined) return;
    const limit = typeof rule.limit === 'function' ? rule.limit(this.config) : rule.limit;
    await this.consume(rule.scope, key, limit, rule.windowMs);
  }

  private resolveKey(rule: RateLimitRule, req: AppRequest): string | undefined {
    if (rule.key === 'ip') return clientIp(req);
    if (rule.key === 'account') {
      const accountId = req.auth?.accountId;
      if (accountId === undefined)
        throw new Error(`@RateLimit(${rule.scope}) key 'account' cần JwtAuthGuard chạy trước`);
      return accountId;
    }
    return rule.key(req);
  }
}
