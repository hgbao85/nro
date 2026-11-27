// Guard global: lưới an toàn `rl:api_ip:{ip}` = RL_API_PER_MIN_PER_IP/phút cho mọi route `/api/*` KHÔNG có
// `@RateLimit` riêng (PROTOCOL.md mục 9). `GET /health` không giới hạn (D-19): nằm ngoài /api và có @SkipRateLimit.
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppRequest } from '../http/app-request';
import { RateLimitService } from './rate-limit.service';
import { MINUTE_MS, RATE_LIMIT_RULES, type RateLimitRule, SKIP_RATE_LIMIT } from './rate-limit.types';

export const API_SAFETY_NET_RULE: RateLimitRule = {
  scope: 'api_ip',
  limit: (config) => config.RL_API_PER_MIN_PER_IP,
  windowMs: MINUTE_MS,
  key: 'ip',
};

@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(SKIP_RATE_LIMIT, targets) === true) return true;
    if (this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, targets) !== undefined)
      return true;
    const req = context.switchToHttp().getRequest<AppRequest>();
    if (!req.path.startsWith('/api/')) return true;
    await this.rateLimit.apply(API_SAFETY_NET_RULE, req);
    return true;
  }
}
