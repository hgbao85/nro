// `@RateLimit(...rules)` gắn luật cho route và tự thêm RateLimitGuard; `@SkipRateLimit()` tắt lưới an toàn `api_ip`.
// Với key 'account', đặt `@RateLimit` PHÍA TRÊN `@UseGuards(JwtAuthGuard)` (decorator gần method chạy trước,
// nên JwtAuthGuard đứng trước RateLimitGuard trong danh sách guard) hoặc đặt JwtAuthGuard ở mức controller.
import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { RateLimitGuard } from './rate-limit.guard';
import { RATE_LIMIT_RULES, type RateLimitRule, SKIP_RATE_LIMIT } from './rate-limit.types';

export const RateLimit = (...rules: RateLimitRule[]): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(RATE_LIMIT_RULES, rules), UseGuards(RateLimitGuard));

export const SkipRateLimit = (): MethodDecorator & ClassDecorator => SetMetadata(SKIP_RATE_LIMIT, true);
