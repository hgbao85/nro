// P1-24, P1-32: công cụ dev `POST /api/dev/characters/:id/stats` (D-16, D-19; ARCHITECTURE.md mục 12; A-205, A-206)
// trên app thật (DB `dragonworld_test`, Redis /1, socket `/game` qua listen(0)). Mốc thời gian lấy `Date.now()` của
// cùng tiến trình (client log `at`) nên không phụ thuộc đồng hồ máy khác. Ca tắt cờ kiểm thêm 404 của
// `GET /api/dev/metrics` (P1-35, NT1-39); phần bật cờ ở dev-metrics.int-spec.ts.
import {
  type ApiError,
  deriveStats,
  type DevSetStatsResponse,
  type EntitySpawnPayload,
  type EntityUpdatePayload,
  type PlayerStatsPayload,
  type SessionWelcomePayload,
  toPlayerStatsPayload,
} from '@dw/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { connectGame, type GameClient, handshakeAuth } from './support/game-client';
import { createPlayableCharacter } from './support/game-fixtures';
import { createTestPlayer, signAccessToken, type TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { createTestApp, devTestConfig, listenTestApp, type TestApp } from './support/test-app';

const STATS_PUSH_MAX_MS = 500;

let t: TestApp & { baseUrl: string };
let prisma: PrismaService;
const clients: GameClient[] = [];

const code = (res: request.Response): string => (res.body as ApiError).error.code;
const statsOf = (res: request.Response): PlayerStatsPayload => (res.body as DevSetStatsResponse).stats;
const setStats = (app: TestApp, p: TestPlayer, id: string, body: object): request.Test =>
  request(app.app.getHttpServer()).post(`/api/dev/characters/${id}/stats`).set('Authorization', p.bearer).send(body);

async function playerWithCharacter(role: 'PLAYER' | 'ADMIN' = 'PLAYER'): Promise<{ p: TestPlayer; id: string }> {
  const p = await createTestPlayer(prisma, t.config, role);
  const { id } = await createPlayableCharacter(prisma, p.accountId);
  return { p, id };
}

async function online(
  p: TestPlayer,
  id: string,
): Promise<{ c: GameClient; welcome: SessionWelcomePayload; stats: PlayerStatsPayload }> {
  const c = connectGame(t.baseUrl, handshakeAuth(p, id));
  clients.push(c);
  const { welcome, stats } = await c.enterWorld();
  return { c, welcome, stats };
}

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp({}, { config: devTestConfig(RELAXED_SOCKET_ENV) });
  prisma = t.app.get(PrismaService);
});

afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

afterAll(async () => {
  await t?.close();
});

describe('route chỉ tồn tại khi NODE_ENV=development và DEV_TOOLS=true (D-16)', () => {
  it.each([
    ['NODE_ENV=test, DEV_TOOLS=true', () => createTestApp({ ...RELAXED_SOCKET_ENV, DEV_TOOLS: 'true' })],
    [
      'NODE_ENV=development, DEV_TOOLS=false',
      async (): Promise<TestApp> => {
        const app = await listenTestApp({}, { config: devTestConfig({ ...RELAXED_SOCKET_ENV, DEV_TOOLS: 'false' }) });
        return app;
      },
    ],
  ])('%s → 404 NOT_FOUND', async (_label, make) => {
    const other = await make();
    try {
      const p = await createTestPlayer(prisma, other.config);
      const res = await setStats(other, p, '5b0c6f9e-2d7a-4c1e-9f3b-8a2d4e6f1c3b', { hp: 1 });
      expect(res.status).toBe(404);
      expect(code(res)).toBe('NOT_FOUND');
      // GET /api/dev/metrics (P1-35, D-19, NT1-39): cùng module nên cũng không tồn tại, kể cả khi có Bearer.
      for (const auth of [undefined, p.bearer]) {
        const get = request(other.app.getHttpServer()).get('/api/dev/metrics?clients=1');
        const metrics = await (auth === undefined ? get : get.set('Authorization', auth));
        expect(metrics.status).toBe(404);
        expect(code(metrics)).toBe('NOT_FOUND');
      }
    } finally {
      await other.close();
    }
  });
});

describe('nhân vật đang online (ARCHITECTURE.md mục 12, A-205)', () => {
  it('player:stats đầu tiên sau map:ready bằng toPlayerStatsPayload(dòng DB) (P1-32)', async () => {
    const { p, id } = await playerWithCharacter();
    const { stats } = await online(p, id);
    const row = await prisma.character.findUniqueOrThrow({ where: { id } });
    expect(stats).toEqual(toPlayerStatsPayload(row));
  });

  it('chủ đổi hp → player:stats mới ≤ 500 ms sau request, 200 { stats }, DB đã ghi, audit dev.stats.set', async () => {
    const { p, id } = await playerWithCharacter();
    const { c, stats } = await online(p, id);
    const sentAt = Date.now();
    const res = await setStats(t, p, id, { hp: 7 });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body as object)).toEqual(['stats']);
    expect(statsOf(res)).toEqual({ ...stats, hp: 7 });
    const pushed = await c.waitFor('player:stats', (x) => (x as PlayerStatsPayload).hp === 7, 3_000);
    expect(pushed).toEqual({ ...stats, hp: 7 });
    const at = c.log.find((e) => e.event === 'player:stats' && e.payload === pushed)?.at ?? Number.POSITIVE_INFINITY;
    expect(at - sentAt).toBeLessThanOrEqual(STATS_PUSH_MAX_MS);
    expect((await prisma.character.findUniqueOrThrow({ where: { id } })).hp).toBe(7);
    await t.app.get(AuditService).flush();
    const audit = await prisma.auditLog.findMany({ where: { action: 'dev.stats.set', characterId: id } });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorAccountId: p.accountId, targetType: 'character', targetId: id });
    expect(audit[0]?.metadata).toEqual({ hp: 7, level: 1, online: true });
  });

  it("exp '300' → cấp 3; entity:update { eid, level: 3 } tới chủ và người quan sát", async () => {
    const owner = await playerWithCharacter();
    const watcher = await playerWithCharacter();
    const { c, welcome } = await online(owner.p, owner.id);
    const eid = welcome.you.eid;
    const w = await online(watcher.p, watcher.id);
    await w.c.waitFor('entity:spawn', (x) => (x as EntitySpawnPayload).entities.some((s) => s.eid === eid), 3_000);
    const res = await setStats(t, owner.p, owner.id, { exp: '300' });
    expect(res.status).toBe(200);
    expect(statsOf(res)).toMatchObject({ level: 3, exp: '300', expToNext: '600' });
    const isUpdate = (x: unknown): boolean => {
      const u = x as EntityUpdatePayload;
      return u.eid === eid && u.level === 3;
    };
    expect(await c.waitFor('entity:update', isUpdate, 3_000)).toEqual({ eid, level: 3 });
    expect(await w.c.waitFor('entity:update', isUpdate, 3_000)).toEqual({ eid, level: 3 });
    await c.waitFor('player:stats', (x) => (x as PlayerStatsPayload).level === 3, 3_000);
    const row = await prisma.character.findUniqueOrThrow({ where: { id: owner.id } });
    expect([row.exp, row.level]).toEqual([300n, 3]);
  });

  it('hp vượt max bị kẹp về hpMax của tộc', async () => {
    const { p, id } = await playerWithCharacter();
    await online(p, id);
    const res = await setStats(t, p, id, { hp: 2_000_000_000 });
    expect(res.status).toBe(200);
    expect(statsOf(res).hp).toBe(deriveStats('HUMAN').hpMax);
  });
});

describe('quyền (A-206)', () => {
  it('ADMIN đổi nhân vật của tài khoản khác → 200', async () => {
    const target = await playerWithCharacter();
    const admin = await createTestPlayer(prisma, t.config, 'ADMIN');
    const res = await setStats(t, admin, target.id, { ki: 1 });
    expect(res.status).toBe(200);
    expect(statsOf(res).ki).toBe(1);
  });

  it('PLAYER khác → 404 CHARACTER_NOT_FOUND; claim JWT ADMIN nhưng DB là PLAYER → 404', async () => {
    const target = await playerWithCharacter();
    const other = await createTestPlayer(prisma, t.config);
    const res = await setStats(t, other, target.id, { hp: 1 });
    expect(res.status).toBe(404);
    expect(code(res)).toBe('CHARACTER_NOT_FOUND');
    const forged = signAccessToken(t.config, { sub: other.accountId, sid: other.sid, role: 'ADMIN' });
    const res2 = await setStats(t, { ...other, bearer: `Bearer ${forged}` }, target.id, { hp: 1 });
    expect(res2.status).toBe(404);
    expect((await prisma.character.findUniqueOrThrow({ where: { id: target.id } })).hp).not.toBe(1);
  });

  it('ADMIN bị BANNED → 404; nhân vật đã xoá mềm → 404', async () => {
    const target = await playerWithCharacter();
    const admin = await createTestPlayer(prisma, t.config, 'ADMIN');
    await prisma.account.update({ where: { id: admin.accountId }, data: { status: 'BANNED' } });
    expect((await setStats(t, admin, target.id, { hp: 1 })).status).toBe(404);
    await prisma.character.update({ where: { id: target.id }, data: { deletedAt: new Date(), nameNormalized: null } });
    const res = await setStats(t, target.p, target.id, { hp: 1 });
    expect(res.status).toBe(404);
    expect(code(res)).toBe('CHARACTER_NOT_FOUND');
  });
});

describe('nhân vật offline', () => {
  it('ghi thẳng DB (kẹp hp, cấp từ exp), trả stats của dòng mới; audit online=false', async () => {
    const { p, id } = await playerWithCharacter();
    const res = await setStats(t, p, id, { hp: 2_000_000_000, exp: '100' });
    expect(res.status).toBe(200);
    const row = await prisma.character.findUniqueOrThrow({ where: { id } });
    expect([row.hp, row.exp, row.level]).toEqual([deriveStats('HUMAN').hpMax, 100n, 2]);
    expect(statsOf(res)).toEqual(toPlayerStatsPayload(row));
    await t.app.get(AuditService).flush();
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'dev.stats.set', characterId: id } });
    expect(audit.metadata).toEqual({ hp: deriveStats('HUMAN').hpMax, exp: '100', level: 2, online: false });
  });

  it('vào game sau khi đổi offline: player:stats mang giá trị mới', async () => {
    const { p, id } = await playerWithCharacter();
    expect((await setStats(t, p, id, { ki: 3 })).status).toBe(200);
    const { stats } = await online(p, id);
    expect(stats.ki).toBe(3);
  });
});

describe('kiểm dữ liệu vào → 400 VALIDATION_FAILED', () => {
  it.each([
    ['body rỗng', {}],
    ['trường thừa', { hp: 1, gold: '5' }],
    ['hp âm', { hp: -1 }],
    ['hp không nguyên', { hp: 1.5 }],
    ['exp thập phân', { exp: '1.5' }],
    ['exp dạng số', { exp: 300 }],
  ])('%s', async (_label, body) => {
    const { p, id } = await playerWithCharacter();
    const res = await setStats(t, p, id, body);
    expect(res.status).toBe(400);
    expect(code(res)).toBe('VALIDATION_FAILED');
  });

  it(':id không phải UUID', async () => {
    const { p } = await playerWithCharacter();
    const res = await setStats(t, p, 'abc', { hp: 1 });
    expect(res.status).toBe(400);
    expect(code(res)).toBe('VALIDATION_FAILED');
  });

  it('thiếu Bearer → 401', async () => {
    const res = await request(t.app.getHttpServer()).post('/api/dev/characters/abc/stats').send({ hp: 1 });
    expect(res.status).toBe(401);
  });
});
