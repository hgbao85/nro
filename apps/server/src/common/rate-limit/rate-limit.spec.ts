import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { loadConfig } from '../../infra/config/load-config';
import type { RedisService } from '../../infra/redis/redis.service';
import { AppError } from '../errors/app-error';
import type { AppRequest } from '../http/app-request';
import { ApiRateLimitGuard } from './api-rate-limit.guard';
import { RateLimit, SkipRateLimit } from './rate-limit.decorator';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService, rateLimitKey } from './rate-limit.service';

function fakeRedis(reply: { allowed: boolean; count: number; retryAfterMs: number }, ready = true) {
  const slidingWindow = vi.fn(async () => reply);
  return { redis: { isReady: ready, slidingWindow } as unknown as RedisService, slidingWindow };
}

const config: AppConfig = loadConfig({ RL_LOGIN_PER_10MIN_PER_IP: '7', RL_API_PER_MIN_PER_IP: '9' });
const req = (patch: Partial<AppRequest> = {}): AppRequest =>
  ({ path: '/api/x', socket: { remoteAddress: '::ffff:10.0.0.5' }, ...patch }) as unknown as AppRequest;

async function rejectionOf(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected AppError');
}

describe('RateLimitService', () => {
  it('key `rl:{scope}:{key}`, ngưỡng đọc từ AppConfig, IP chuẩn hoá', async () => {
    const { redis, slidingWindow } = fakeRedis({ allowed: true, count: 1, retryAfterMs: 0 });
    const svc = new RateLimitService(redis, config);
    await svc.apply(
      { scope: 'auth_login_ip', limit: (c) => c.RL_LOGIN_PER_10MIN_PER_IP, windowMs: 600_000, key: 'ip' },
      req(),
    );
    expect(slidingWindow).toHaveBeenCalledWith('rl:auth_login_ip:10.0.0.5', 7, 600_000);
    expect(rateLimitKey('a', 'b')).toBe('rl:a:b');
  });

  it('vượt ngưỡng → 429 RATE_LIMITED, Retry-After làm tròn lên giây', async () => {
    const { redis } = fakeRedis({ allowed: false, count: 3, retryAfterMs: 1201 });
    const err = await rejectionOf(new RateLimitService(redis, config).consume('api_ip', '1.2.3.4', 3, 60_000));
    expect(err.code).toBe('RATE_LIMITED');
    expect(err.retryAfterSec).toBe(2);
  });

  it('Redis chưa sẵn sàng hoặc lỗi → 503 SERVICE_UNAVAILABLE (fail-closed)', async () => {
    const down = fakeRedis({ allowed: true, count: 0, retryAfterMs: 0 }, false);
    expect((await rejectionOf(new RateLimitService(down.redis, config).consume('api_ip', 'k', 1, 1000))).code).toBe(
      'SERVICE_UNAVAILABLE',
    );
    const broken = { isReady: true, slidingWindow: vi.fn(async () => Promise.reject(new Error('boom'))) };
    const svc = new RateLimitService(broken as unknown as RedisService, config);
    expect((await rejectionOf(svc.consume('api_ip', 'k', 1, 1000))).code).toBe('SERVICE_UNAVAILABLE');
  });

  it("key 'account' lấy req.auth.accountId; hàm key trả undefined thì bỏ qua luật", async () => {
    const { redis, slidingWindow } = fakeRedis({ allowed: true, count: 1, retryAfterMs: 0 });
    const svc = new RateLimitService(redis, config);
    const auth = { accountId: 'acc-1', sessionId: 's', role: 'PLAYER' as const };
    await svc.apply({ scope: 'char_create_acc', limit: 10, windowMs: 1000, key: 'account' }, req({ auth }));
    expect(slidingWindow).toHaveBeenLastCalledWith('rl:char_create_acc:acc-1', 10, 1000);
    await svc.apply({ scope: 'x', limit: 1, windowMs: 1000, key: () => undefined }, req());
    expect(slidingWindow).toHaveBeenCalledTimes(1);
    await expect(svc.apply({ scope: 'y', limit: 1, windowMs: 1000, key: 'account' }, req())).rejects.toThrow(
      /JwtAuthGuard/,
    );
  });
});

class Probe {
  @RateLimit({ scope: 'auth_login_ip', limit: 1, windowMs: 1000, key: 'ip' })
  limited(): void {}
  plain(): void {}
  @SkipRateLimit()
  skipped(): void {}
}

const ctxFor = (handler: () => void, request: AppRequest): ExecutionContext =>
  ({
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => Probe,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

describe('guards', () => {
  const reflector = new Reflector();

  it('RateLimitGuard áp luật của route; ApiRateLimitGuard bỏ qua route đó', async () => {
    const { redis, slidingWindow } = fakeRedis({ allowed: true, count: 1, retryAfterMs: 0 });
    const svc = new RateLimitService(redis, config);
    const proto = Probe.prototype;
    expect(await new RateLimitGuard(reflector, svc).canActivate(ctxFor(proto.limited, req()))).toBe(true);
    expect(slidingWindow).toHaveBeenLastCalledWith('rl:auth_login_ip:10.0.0.5', 1, 1000);
    await new ApiRateLimitGuard(reflector, svc).canActivate(ctxFor(proto.limited, req()));
    expect(slidingWindow).toHaveBeenCalledTimes(1);
  });

  it('ApiRateLimitGuard: route /api không có luật → api_ip; @SkipRateLimit hoặc ngoài /api → bỏ qua', async () => {
    const { redis, slidingWindow } = fakeRedis({ allowed: true, count: 1, retryAfterMs: 0 });
    const guard = new ApiRateLimitGuard(reflector, new RateLimitService(redis, config));
    const proto = Probe.prototype;
    await guard.canActivate(ctxFor(proto.plain, req()));
    expect(slidingWindow).toHaveBeenLastCalledWith('rl:api_ip:10.0.0.5', 9, 60_000);
    await guard.canActivate(ctxFor(proto.skipped, req()));
    await guard.canActivate(ctxFor(proto.plain, req({ path: '/health' })));
    expect(slidingWindow).toHaveBeenCalledTimes(1);
  });
});
