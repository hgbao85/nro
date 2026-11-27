// P1-17: GET /health (D-19, ARCHITECTURE.md mục 16.2, TC-P1-NET-06, TC-P1-NET-09).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetTestData } from './support/reset-test-data';
import { TcpProxy } from './support/tcp-proxy';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';
import { waitFor } from './support/wait-for';

const HEALTH_KEYS = ['db', 'redis', 'status', 'uptimeSec', 'version'];

describe('GET /health', () => {
  let t: TestApp;

  beforeAll(async () => {
    await resetTestData();
    t = await createTestApp({ RL_API_PER_MIN_PER_IP: '1' });
  });
  afterAll(async () => {
    await t.close();
  });

  it('200 với db/redis up và đúng shape', async () => {
    const res = await request(t.app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(Object.keys(res.body as object).sort()).toEqual(HEALTH_KEYS);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up', redis: 'up', version: t.config.APP_VERSION });
    expect(Number.isInteger((res.body as { uptimeSec: number }).uptimeSec)).toBe(true);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('nằm ở gốc, không có dưới /api', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/health');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('không bị rate limit (D-19), kể cả khi lưới an toàn /api chỉ cho 1 lượt', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(t.app.getHttpServer()).get('/health');
      expect(res.status).toBe(200);
    }
  });
});

describe('GET /health khi Redis không sẵn sàng', () => {
  it('503 degraded khi REDIS_URL trỏ tới cổng đóng; server vẫn khởi động được', async () => {
    const t = await createTestApp({ REDIS_URL: 'redis://127.0.0.1:6399/1' });
    try {
      const res = await request(t.app.getHttpServer()).get('/health');
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ status: 'degraded', db: 'up', redis: 'down' });
    } finally {
      await t.close();
    }
  });

  it('Redis mất kết nối → 503, có lại → 200 (tự phục hồi)', async () => {
    const target = new URL(resolveTestTargets().redisUrl);
    const proxy = new TcpProxy(target.hostname, Number(target.port || 6379));
    const port = await proxy.start(0);
    const t = await createTestApp({ REDIS_URL: `redis://127.0.0.1:${port}/1` });
    const statusOf = async (): Promise<number> => (await request(t.app.getHttpServer()).get('/health')).status;
    try {
      expect(await statusOf()).toBe(200);
      await proxy.stop();
      await waitFor(async () => (await statusOf()) === 503, 5000);
      const down = await request(t.app.getHttpServer()).get('/health');
      expect(down.body).toMatchObject({ status: 'degraded', redis: 'down' });
      await proxy.start(port);
      await waitFor(async () => (await statusOf()) === 200, 10_000, 250);
    } finally {
      await t.close();
      await proxy.stop();
    }
  });
});
