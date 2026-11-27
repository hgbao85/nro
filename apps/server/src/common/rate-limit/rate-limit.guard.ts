// Guard áp các luật `@RateLimit(...)` của route (theo thứ tự khai báo; luật đầu tiên vượt ngưỡng dừng request).
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppRequest } from '../http/app-request';
import { RateLimitService } from './rate-limit.service';
import { RATE_LIMIT_RULES, type RateLimitRule } from './rate-limit.types';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rules === undefined || rules.length === 0) return true;
    const req = context.switchToHttp().getRequest<AppRequest>();
    for (const rule of rules) await this.rateLimit.apply(rule, req);
    return true;
  }
}
