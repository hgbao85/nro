import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiRateLimitGuard } from './api-rate-limit.guard';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService } from './rate-limit.service';

/** Global để `@RateLimit()` dùng được ở controller của mọi module. */
@Global()
@Module({
  providers: [RateLimitService, RateLimitGuard, { provide: APP_GUARD, useClass: ApiRateLimitGuard }],
  exports: [RateLimitService, RateLimitGuard],
})
export class RateLimitModule {}
