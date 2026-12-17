// P1-26 (PROTOCOL.md mục 2.7, 2.8, 5.4, 5.6, 5.15, 8.4–8.6; D-10, D-26, D-29, D-30, A-152, A-209, A-212, A-285): vòng
// đời phiên sau handshake — đăng nhập đè cùng/khác nhân vật, kick do thu hồi phiên (đăng xuất NT1-50, dùng lại refresh
// token NT1-10, đặt lại mật khẩu NT1-11), xoá nhân vật, không hoạt động; ngắt chủ động của client lưu + gỡ ngay,
// map:ready sai, tự kích hoạt sau 15 s. Mất transport (LINKDEAD, grace, resume) ở reconnect.int-spec.ts.
import { Buttons, PROTOCOL_VERSION, type SessionWelcomePayload, type WorldSnapshot } from '@dw/shared';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit';
import { PasswordResetService } from '../src/modules/auth/password-reset.service';
import { WorldService } from '../src/modules/world';
import { errorCodeOf, http, logout, refresh, refreshTokenOf, registered, RELAXED_AUTH_ENV } from './support/auth-http';
import { messageIdsFor, resetLinkOf, waitForNewMessage } from './support/auth-mailpit';
import { connectGame, emitWithAck, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { createPlayableCharacter, playerWithCharacter } from './support/game-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };

const ENV = { ...RELAXED_AUTH_ENV, ...RELAXED_SOCKET_ENV };
const presenceKey = (accountId: string): string => `presence:acc:${accountId}`;

let t: ListeningApp;
let prisma: PrismaService;
let world: WorldService;
let redis: Redis;
const clients: GameClient[] = [];

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp(ENV);
  prisma = t.app.get(PrismaService);
  world = t.app.get(WorldService);
  redis = new Redis(resolveTestTargets().redisUrl);
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  redis?.disconnect();
  await t?.close();
});

const open = (auth: Record<string, unknown>, app: ListeningApp = t, reconnection = true): GameClient => {
  const c = connectGame(app.baseUrl, auth, { reconnection });
  clients.push(c);
  return c;
};
const seed = (app: ListeningApp = t) => playerWithCharacter(app.app.get(PrismaService), app.config);
const snapshots = (c: GameClient): WorldSnapshot[] =>
  c.log.filter((e) => e.event === 'world:snapshot').map((e) => e.payload as WorldSnapshot);
const lastSnapshot = (c: GameClient): WorldSnapshot | undefined => snapshots(c).at(-1);
const entityIds = (accountId: string): string[] => world.findByAccount(accountId).map((e) => e.characterId);
const dbPosX = async (characterId: string): Promise<number> =>
  (await prisma.character.findUniqueOrThrow({ where: { id: characterId }, select: { posX: true } })).posX;
const savedRow = (characterId: string) =>
  prisma.character.findUniqueOrThrow({
    where: { id: characterId },
    select: { mapId: true, posX: true, updatedAt: true },
  });
/** `auth` handshake bằng access token của một phiên đăng nhập thật (đăng ký qua REST). */
const sessionAuth = (token: string, characterId: string): Record<string, unknown> => ({
  token,
  characterId,
  protocolVersion: PROTOCOL_VERSION,
  clientVersion: '0.1.0',
});

/** Giữ RIGHT tới khi snapshot báo đã đi được ≥ `px` so với spawn; trả x cuối. */
async function walkRight(c: GameClient, startX: number, px = 30): Promise<number> {
  await c.sendInputs(Buttons.RIGHT, 10, 50);
  await waitFor(() => Promise.resolve((lastSnapshot(c)?.[2][0] ?? startX) >= startX + px), 5_000);
  return lastSnapshot(c)?.[2][0] ?? startX;
}

describe('đăng nhập đè (D-10)', () => {
  it('cùng nhân vật: socket cũ kicked LOGGED_IN_ELSEWHERE ≤ 1 s, socket mới resumed, map:enter resume, cùng eid + audit', async () => {
    const { player, characterId } = await seed();
    const old = open(handshakeAuth(player, characterId));
    const first = await old.enterWorld();
    const fresh = open(handshakeAuth(player, characterId));
    const welcome = (await fresh.next('session:welcome')) as SessionWelcomePayload;
    const kicked = await old.next('kicked');
    expect(kicked).toEqual({ reason: 'LOGGED_IN_ELSEWHERE', message: 'Tài khoản vừa đăng nhập ở nơi khác.' });
    const kickedAt = old.log.find((e) => e.event === 'kicked')?.at ?? 0;
    const welcomeAt = fresh.log.find((e) => e.event === 'session:welcome')?.at ?? 0;
    expect(Math.abs(kickedAt - welcomeAt)).toBeLessThanOrEqual(1_000);
    expect(welcome.resumed).toBe(true);
    expect(welcome.you.eid).toBe(first.welcome.you.eid);
    expect(await fresh.next('map:enter')).toMatchObject({ reason: 'resume', instanceId: first.enter.instanceId });
    expect(entityIds(player.accountId)).toEqual([characterId]);
    await t.app.get(AuditService).flush();
    const audit = await prisma.auditLog.findFirst({ where: { action: 'session.kick', targetId: player.accountId } });
    expect(audit).toMatchObject({ actorAccountId: player.accountId, characterId, targetType: 'account' });
    expect(audit?.metadata).toEqual({ reason: 'LOGGED_IN_ELSEWHERE' });
  });

  it('khác nhân vật: socket cũ kicked, dòng cũ được lưu, chỉ còn một entity, nhân vật cũ rời online:chars', async () => {
    const { player, characterId: oldChr } = await seed();
    const { id: newChr } = await createPlayableCharacter(prisma, player.accountId);
    const old = open(handshakeAuth(player, oldChr));
    const { enter } = await old.enterWorld();
    const x = await walkRight(old, enter.spawn.x);
    const fresh = open(handshakeAuth(player, newChr));
    await fresh.next('map:enter');
    expect(await old.next('kicked')).toMatchObject({ reason: 'LOGGED_IN_ELSEWHERE' });
    expect(entityIds(player.accountId)).toEqual([newChr]);
    await waitFor(async () => (await dbPosX(oldChr)) > enter.spawn.x, 2_000);
    expect(await dbPosX(oldChr)).toBeGreaterThanOrEqual(x - 1);
    await waitFor(async () => (await redis.zscore('online:chars', oldChr)) === null, 2_000);
    expect(await redis.zscore('online:chars', newChr)).not.toBeNull();
    expect(await redis.hget(presenceKey(player.accountId), 'characterId')).toBe(newChr);
  });
});

describe('kick theo domain event', () => {
  it('đăng xuất ở tab khác → kicked SESSION_REVOKED ≤ 1 s, nhân vật được lưu và gỡ, access token cũ → AUTH_INVALID (D-30, NT1-50)', async () => {
    const session = await registered(t.app);
    const { id } = await createPlayableCharacter(prisma, session.accountId);
    const auth = sessionAuth(session.accessToken, id);
    const c = open(auth);
    const { enter } = await c.enterWorld();
    const x = await walkRight(c, enter.spawn.x);
    const sentAt = Date.now();
    expect((await logout(t.app, session.refreshToken)).status).toBe(204);
    expect(await c.next('kicked', 2_000)).toMatchObject({ reason: 'SESSION_REVOKED' });
    const kickedAt = c.log.find((e) => e.event === 'kicked')?.at ?? Number.POSITIVE_INFINITY;
    expect(kickedAt - sentAt).toBeLessThanOrEqual(1_000);
    await waitFor(() => Promise.resolve(entityIds(session.accountId).length === 0), 2_000);
    // Lưu lúc gỡ (world.leave): dòng DB được ghi sau lúc đăng xuất, đúng map và vị trí cuối.
    await waitFor(async () => (await savedRow(id)).updatedAt.getTime() >= sentAt, 2_000, 25);
    const row = await savedRow(id);
    expect(row.mapId).toBe(enter.mapId);
    expect(row.posX).toBeGreaterThanOrEqual(x - 1);
    expect((await open(auth, t, false).connectError()).code).toBe('AUTH_INVALID');
  });

  it('trình lại refresh token thế hệ cũ (TOKEN_REUSE) → socket của sid nhận kicked SESSION_REVOKED, entity gỡ (NT1-10)', async () => {
    const session = await registered(t.app);
    const { id } = await createPlayableCharacter(prisma, session.accountId);
    const c = open(sessionAuth(session.accessToken, id));
    await c.enterWorld();
    const rotated = await refresh(t.app, session.refreshToken);
    expect(rotated.status).toBe(200);
    const reused = await refresh(t.app, session.refreshToken); // token gen 0 đã bị xoay
    expect([reused.status, errorCodeOf(reused)]).toEqual([401, 'REFRESH_INVALID']);
    expect(await c.next('kicked')).toMatchObject({ reason: 'SESSION_REVOKED' });
    await waitFor(() => Promise.resolve(entityIds(session.accountId).length === 0), 2_000);
    expect(errorCodeOf(await refresh(t.app, refreshTokenOf(rotated)))).toBe('REFRESH_INVALID');
  });

  it('đặt lại mật khẩu → socket đang mở nhận kicked SESSION_REVOKED, entity gỡ (D-30, NT1-11)', async () => {
    const session = await registered(t.app);
    const { id } = await createPlayableCharacter(prisma, session.accountId);
    const c = open(sessionAuth(session.accessToken, id));
    await c.enterWorld();
    const known = await messageIdsFor(session.user.email);
    expect((await http(t.app).post('/api/auth/forgot-password').send({ email: session.user.email })).status).toBe(200);
    await t.app.get(PasswordResetService).flush();
    const { token } = resetLinkOf((await waitForNewMessage(session.user.email, known)).text);
    const res = await http(t.app).post('/api/auth/reset-password').send({ token, newPassword: 'brand-new-secret-77' });
    expect(res.status).toBe(200);
    expect(await c.next('kicked')).toMatchObject({ reason: 'SESSION_REVOKED' });
    await waitFor(() => Promise.resolve(entityIds(session.accountId).length === 0), 2_000);
  });

  it('DELETE /api/characters/:id → kicked CHARACTER_DELETED, dòng đã xoá không bị ghi lại (A-152)', async () => {
    const { player, characterId } = await seed();
    const c = open(handshakeAuth(player, characterId));
    const { enter } = await c.enterWorld();
    await walkRight(c, enter.spawn.x);
    const { name } = await prisma.character.findUniqueOrThrow({ where: { id: characterId }, select: { name: true } });
    const res = await request(t.app.getHttpServer())
      .delete(`/api/characters/${characterId}`)
      .set('Authorization', player.bearer)
      .send({ confirmName: name });
    expect(res.status).toBe(204);
    expect(await c.next('kicked')).toMatchObject({ reason: 'CHARACTER_DELETED' });
    const after = await prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    await sleep(1_000);
    const later = await prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    expect(later.deletedAt).not.toBeNull();
    expect(later.posX).toBe(after.posX); // autosave lúc đang đi (P1-33) có thể đã ghi trước khi xoá; sau xoá thì không
    expect(later.updatedAt.getTime()).toBe(after.updatedAt.getTime());
    expect(entityIds(player.accountId)).toEqual([]);
  });
});

describe('time:ping', () => {
  it('time:pong trả nguyên clientTime, serverTime epoch và tick số thực', async () => {
    const { player, characterId } = await seed();
    const c = open(handshakeAuth(player, characterId));
    const welcome = (await c.next('session:welcome')) as SessionWelcomePayload;
    c.socket.emit('time:ping', { clientTime: 1234.5 });
    const pong = (await c.next('time:pong')) as { clientTime: number; serverTime: number; tick: number };
    expect(pong.clientTime).toBe(1234.5);
    expect(Math.abs(pong.serverTime - Date.now())).toBeLessThan(5_000);
    expect(Number.isFinite(pong.tick)).toBe(true);
    expect(pong.tick).toBeGreaterThanOrEqual(welcome.tick);
    expect(Math.round(pong.tick * 100) / 100).toBe(pong.tick);
  });
});

describe('ngắt chủ động của client: lưu + gỡ ngay (D-26, A-285)', () => {
  it('client namespace disconnect → presence xoá, online:chars rời, DB lưu ≤ 1 s, entity gỡ', async () => {
    const { player, characterId } = await seed();
    const c = open(handshakeAuth(player, characterId), t, false);
    const { enter } = await c.enterWorld();
    const x = await walkRight(c, enter.spawn.x);
    await waitFor(async () => (await redis.exists(presenceKey(player.accountId))) === 1, 2_000);
    const closedAt = Date.now();
    c.socket.disconnect();
    await waitFor(async () => (await dbPosX(characterId)) > enter.spawn.x, 2_000, 25);
    expect(Date.now() - closedAt).toBeLessThanOrEqual(1_500);
    expect(await dbPosX(characterId)).toBeGreaterThanOrEqual(x - 1);
    expect(entityIds(player.accountId)).toEqual([]);
    await waitFor(async () => (await redis.exists(presenceKey(player.accountId))) === 0, 2_000);
    expect(await redis.zscore('online:chars', characterId)).toBeNull();
  });
});

describe('map:ready', () => {
  it('sai map/khu → ack MAP_MISMATCH, không có event error, không tính vi phạm', async () => {
    const { player, characterId } = await seed();
    const c = open(handshakeAuth(player, characterId));
    await c.next('map:enter');
    const ack = await emitWithAck(c.socket, 'map:ready', { mapId: 'windy_meadow', instanceId: 'windy_meadow:1' });
    expect(ack).toEqual({ ok: false, code: 'MAP_MISMATCH' });
    await sleep(300);
    expect(c.log.filter((e) => e.event === 'error')).toEqual([]);
  });

  it('không gửi map:ready 15 s → tự kích hoạt (có snapshot) nhưng move:input vẫn bị bỏ tới khi map:ready', async () => {
    const { player, characterId } = await seed();
    const c = open(handshakeAuth(player, characterId));
    const enter = (await c.next('map:enter')) as { mapId: string; instanceId: string; spawn: { x: number } };
    await c.next('world:snapshot', 20_000);
    await c.sendInputs(Buttons.RIGHT, 10, 50);
    await sleep(500);
    const before = lastSnapshot(c);
    expect(before?.[1]).toBe(0);
    expect(Math.abs((before?.[2][0] ?? 0) - enter.spawn.x)).toBeLessThan(1);
    expect(await emitWithAck(c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId })).toEqual({
      ok: true,
    });
    const lastSeq = await c.sendInputs(Buttons.RIGHT, 5, 50);
    await waitFor(() => Promise.resolve((lastSnapshot(c)?.[1] ?? 0) >= lastSeq), 3_000);
    expect(c.log.filter((e) => e.event === 'error')).toEqual([]);
  }, 25_000);
});

describe('IDLE_TIMEOUT_MS=1000', () => {
  let app: ListeningApp;
  beforeAll(async () => {
    app = await listenTestApp({ ...ENV, IDLE_TIMEOUT_MS: '1000' });
  });
  afterAll(async () => {
    await app?.close();
  });

  it('không hoạt động → kicked IDLE_TIMEOUT ≤ 3 s, entity gỡ', async () => {
    const { player, characterId } = await seed(app);
    const c = open(handshakeAuth(player, characterId), app);
    await c.enterWorld();
    const enteredAt = Date.now();
    expect(await c.next('kicked', 4_000)).toMatchObject({ reason: 'IDLE_TIMEOUT' });
    expect(Date.now() - enteredAt).toBeLessThanOrEqual(3_000);
    await waitFor(() => Promise.resolve(app.app.get(WorldService).findByAccount(player.accountId).length === 0), 2_000);
  });
});
