import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { RedisService } from '../../infra/redis/redis.service';
import { HealthService } from './health.service';

const config = loadConfig({ NODE_ENV: 'test' });

function service(db: () => Promise<unknown>, redisUp: boolean): HealthService {
  const prisma = { $queryRaw: vi.fn(db) } as unknown as PrismaService;
  const redis = { ping: vi.fn(async () => redisUp) } as unknown as RedisService;
  return new HealthService(prisma, redis, config);
}

describe('HealthService', () => {
  it('cả hai up → ok', async () => {
    const r = await service(async () => [{ '?column?': 1 }], true).check();
    expect(r).toEqual({
      status: 'ok',
      db: 'up',
      redis: 'up',
      uptimeSec: expect.any(Number),
      version: config.APP_VERSION,
    });
  });

  it('Redis down → degraded', async () => {
    expect(await service(async () => [], false).check()).toMatchObject({ status: 'degraded', db: 'up', redis: 'down' });
  });

  it('DB lỗi hoặc treo quá 1 s → db down', async () => {
    expect(await service(async () => Promise.reject(new Error('P1001')), true).check()).toMatchObject({ db: 'down' });
    vi.useFakeTimers();
    try {
      const pending = service(() => new Promise(() => undefined), true).check();
      await vi.advanceTimersByTimeAsync(1001);
      expect(await pending).toMatchObject({ status: 'degraded', db: 'down', redis: 'up' });
    } finally {
      vi.useRealTimers();
    }
  });
});
