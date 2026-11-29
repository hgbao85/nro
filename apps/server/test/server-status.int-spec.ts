// P1-22: GET /api/public/status, GET /api/public/terms, MAINTENANCE_MODE (PROTOCOL.md mục 10.5; DATABASE.md mục 11.1,
// 11.2; D-14, D-31; NT1-12 phần REST, TC-P1-AUTH-16).
import { readFile } from 'node:fs/promises';
import type { PublicStatusResponse } from '@dw/shared';
import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED_ANNOUNCEMENT_IDS, seedAnnouncements, seedTerms, TERMS_VERSION } from '../prisma/seed';
import { TERMS_FILE } from '../prisma/seeds/terms.seed';
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const STATUS_KEYS = ['announcements', 'maintenance', 'minClientVersion', 'protocolVersion', 'serverTime'];
const ANNOUNCEMENT_KEYS = ['body', 'endsAt', 'id', 'kind', 'startsAt', 'title'];
const DAY_MS = 86_400_000;

describe('GET /api/public/status + /api/public/terms', () => {
  let t: TestApp;
  let prisma: PrismaClient;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    await resetTestData();
    t = await createTestApp({});
    prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: resolveTestTargets().databaseUrl }));
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await t.close();
  });

  it('seed: trả 1 EVENT + 1 MAINTENANCE đang bật (priority giảm dần), không trả EVENT đã tắt; no-store', async () => {
    const before = Date.now();
    const res = await http().get('/api/public/status');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.body as PublicStatusResponse;
    expect(Object.keys(body).sort()).toEqual(STATUS_KEYS);
    expect(body.announcements.map((a) => a.id)).toEqual([
      SEED_ANNOUNCEMENT_IDS.festival,
      SEED_ANNOUNCEMENT_IDS.maintenance,
    ]);
    expect(body.announcements.map((a) => a.kind)).toEqual(['EVENT', 'MAINTENANCE']);
    for (const a of body.announcements) expect(Object.keys(a).sort()).toEqual(ANNOUNCEMENT_KEYS);
    const maintenanceNotice = body.announcements[1];
    expect(body.maintenance).toEqual({
      active: false,
      message: maintenanceNotice?.body,
      startsAt: null,
      endsAt: null,
    });
    expect(body.announcements[0]?.startsAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(body.serverTime).toBeGreaterThanOrEqual(before);
    expect(body.serverTime).toBeLessThanOrEqual(Date.now());
    expect(body.protocolVersion).toBe(1);
    expect(body.minClientVersion).toBe(t.config.MIN_CLIENT_VERSION);
  });

  it('nội dung HTML trả nguyên văn dạng chuỗi; lọc theo endsAt; thông báo sắp diễn ra vẫn hiện; tối đa 10', async () => {
    const now = Date.now();
    await prisma.announcement.create({
      data: { kind: 'EVENT', title: '<b>tiêu đề</b>', body: '<img src=x onerror=alert(1)>', priority: 50 },
    });
    await prisma.announcement.create({
      data: { kind: 'EVENT', title: 'Đã hết hạn', body: 'x', priority: 99, endsAt: new Date(now - 1000) },
    });
    await prisma.announcement.create({
      data: {
        kind: 'MAINTENANCE',
        title: 'Sắp bảo trì',
        body: 'Bảo trì lớn',
        priority: 7,
        startsAt: new Date(now + DAY_MS),
      },
    });
    for (let i = 0; i < 10; i += 1) {
      await prisma.announcement.create({ data: { kind: 'EVENT', title: `Phụ ${i}`, body: 'y', priority: -1 } });
    }
    const body = (await http().get('/api/public/status')).body as PublicStatusResponse;
    expect(body.announcements).toHaveLength(10);
    expect(body.announcements[0]).toMatchObject({ title: '<b>tiêu đề</b>', body: '<img src=x onerror=alert(1)>' });
    expect(body.announcements.map((a) => a.title)).not.toContain('Đã hết hạn');
    for (const a of body.announcements) expect(Object.keys(a).sort()).toEqual(ANNOUNCEMENT_KEYS); // không lộ priority
    // MAINTENANCE priority 7 (sắp diễn ra) đứng trước MAINTENANCE seed priority 5 → là nguồn của maintenance.*
    expect(body.maintenance.message).toBe('Bảo trì lớn');
    expect(body.maintenance.startsAt).toBe(new Date(now + DAY_MS).toISOString());
  });

  it('danh sách rỗng: announcements [] và maintenance.message null', async () => {
    await prisma.announcement.deleteMany({});
    const body = (await http().get('/api/public/status')).body as PublicStatusResponse;
    expect(body.announcements).toEqual([]);
    expect(body.maintenance).toEqual({ active: false, message: null, startsAt: null, endsAt: null });
    await seedAnnouncements(prisma);
  });

  it('GET /api/public/terms: { version, contentMarkdown } từ server_settings, cache 300 s', async () => {
    const res = await http().get('/api/public/terms');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.body).toEqual({ version: TERMS_VERSION, contentMarkdown: await readFile(TERMS_FILE, 'utf8') });
  });

  it('terms chưa seed → 500 INTERNAL, body không lộ chi tiết', async () => {
    await prisma.serverSetting.deleteMany({});
    const res = await http().get('/api/public/terms');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: expect.any(String) } });
    expect(JSON.stringify(res.body)).not.toContain('server_settings');
    await seedTerms(prisma);
    expect((await http().get('/api/public/terms')).status).toBe(200);
  });
});

describe('MAINTENANCE_MODE và rate limit của /api/public/status', () => {
  it('MAINTENANCE_MODE=true (đọc lúc khởi động, D-31) → maintenance.active = true', async () => {
    await resetTestData();
    const t = await createTestApp({ MAINTENANCE_MODE: 'true' });
    try {
      const res = await request(t.app.getHttpServer()).get('/api/public/status');
      expect(res.status).toBe(200);
      expect((res.body as PublicStatusResponse).maintenance.active).toBe(true);
      expect((res.body as PublicStatusResponse).maintenance.message).toEqual(expect.any(String));
      // Điều khoản vẫn đọc được khi bảo trì (màn đăng nhập vẫn mở modal điều khoản).
      expect((await request(t.app.getHttpServer()).get('/api/public/terms')).status).toBe(200);
    } finally {
      await t.close();
    }
  });

  it('RL_STATUS_PER_MIN_PER_IP: vượt ngưỡng → 429 RATE_LIMITED + Retry-After, key rl:public_status_ip:{ip}', async () => {
    await resetTestData();
    const limit = 3;
    const t = await createTestApp({ RL_STATUS_PER_MIN_PER_IP: String(limit) });
    const redis = new Redis(resolveTestTargets().redisUrl);
    try {
      for (let i = 0; i < limit; i += 1) {
        expect((await request(t.app.getHttpServer()).get('/api/public/status')).status).toBe(200);
      }
      const res = await request(t.app.getHttpServer()).get('/api/public/status');
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
      expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(await redis.zcard('rl:public_status_ip:127.0.0.1')).toBe(limit);
      expect(await redis.exists('rl:api_ip:127.0.0.1')).toBe(0); // route có luật riêng không dùng lưới an toàn
    } finally {
      redis.disconnect();
      await t.close();
    }
  });

  it('PostgreSQL không sẵn sàng → 503 SERVICE_UNAVAILABLE (fail-closed, ARCHITECTURE.md mục 11.3)', async () => {
    await resetTestData();
    const t = await createTestApp({
      DATABASE_URL_TEST: 'postgresql://dw:unused@127.0.0.1:1/dragonworld_test?connect_timeout=2',
    });
    try {
      for (const path of ['/api/public/status', '/api/public/terms']) {
        const res = await request(t.app.getHttpServer()).get(path);
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ error: { code: 'SERVICE_UNAVAILABLE', message: expect.any(String) } });
      }
    } finally {
      await t.close();
    }
  });
});
