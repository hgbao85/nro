// P1-16: rate limit cửa sổ trượt trên Redis với ngưỡng env nhỏ (PROTOCOL.md mục 9, TC-P1-AUTH-08).
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROBE_SHORT_LIMIT, PROBE_SHORT_WINDOW_MS, ProbeModule } from './support/probe.module';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const LOGIN_LIMIT = 3;
const API_LIMIT = 2;

describe('RateLimitGuard + ApiRateLimitGuard', () => {
  let t: TestApp;
  let redis: Redis;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    await resetTestData();
    t = await createTestApp(
      { RL_LOGIN_PER_10MIN_PER_IP: String(LOGIN_LIMIT), RL_API_PER_MIN_PER_IP: String(API_LIMIT) },
      [ProbeModule],
    );
    redis = new Redis(resolveTestTargets().redisUrl);
  });
  afterAll(async () => {
    redis.disconnect();
    await t.close();
  });

  it('vượt ngưỡng env → 429 RATE_LIMITED + Retry-After (giây); X-Forwarded-For không né được', async () => {
    for (let i = 0; i < LOGIN_LIMIT; i += 1) {
      const ok = await http().get('/api/probe/limited').set('X-Forwarded-For', `203.0.113.${i}`);
      expect(ok.status).toBe(200);
    }
    const res = await http().get('/api/probe/limited').set('X-Forwarded-For', '198.51.100.7');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
    const retryAfter = Number(res.headers['retry-after']);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(600);

    const key = 'rl:auth_login_ip:127.0.0.1';
    expect(await redis.zcard(key)).toBe(LOGIN_LIMIT); // lượt bị từ chối không được ghi
    const ttl = await redis.pttl(key);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(600_000);
  });

  it('route không có @RateLimit dưới /api dùng lưới an toàn api_ip', async () => {
    for (let i = 0; i < API_LIMIT; i += 1) expect((await http().get('/api/probe/plain')).status).toBe(200);
    const res = await http().get('/api/probe/plain');
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBeDefined();
    expect(await redis.exists('rl:api_ip:127.0.0.1')).toBe(1);
  });

  it('cửa sổ trượt: hết cửa sổ thì dùng lại được', async () => {
    for (let i = 0; i < PROBE_SHORT_LIMIT; i += 1) expect((await http().get('/api/probe/short')).status).toBe(200);
    expect((await http().get('/api/probe/short')).status).toBe(429);
    await new Promise((resolve) => setTimeout(resolve, PROBE_SHORT_WINDOW_MS + 150));
    expect((await http().get('/api/probe/short')).status).toBe(200);
  });

  it('/health không tính vào rate limit', async () => {
    for (let i = 0; i < 5; i += 1) expect((await request(t.app.getHttpServer()).get('/health')).status).toBe(200);
  });
});

describe('Rate limit khi Redis không sẵn sàng (fail-closed, A-51, AR-12)', () => {
  it('route có rate limit → 503 SERVICE_UNAVAILABLE', async () => {
    const t = await createTestApp({ REDIS_URL: 'redis://127.0.0.1:6399/1' }, [ProbeModule]);
    try {
      for (const path of ['/api/probe/limited', '/api/probe/plain']) {
        const res = await request(t.app.getHttpServer()).get(path);
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ error: { code: 'SERVICE_UNAVAILABLE', message: expect.any(String) } });
      }
    } finally {
      await t.close();
    }
  });
});
