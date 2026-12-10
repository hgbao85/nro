// P1-34 nối lại (D-10, D-26, D-30, D-35, D-39; PROTOCOL.md mục 2.8, 8.3; A-285..A-290; NT1-29, NT1-30; TC-P1-AC-04,
// TC-P1-MP-09): mất transport → LINKDEAD trong grace (rơi tự nhiên, người khác thấy cờ, không despawn), nối lại trong
// 10 s → resume tại vị trí RAM, hết grace → lưu + gỡ ở cửa sổ 10 000–10 300 ms (mốc log server), D-39 hố/cổng khi
// LINKDEAD, LOADING không socket, message quá 1 KB, takeover, thu hồi phiên, token hết hạn giữa phiên, ping timeout.
import {
  Buttons,
  createMapRegistry,
  type EntitySpawnPayload,
  EntityFlags,
  findSpawn,
  type MapEnterPayload,
  type MapPortal,
  type MapSpawn,
  round2,
  type SessionWelcomePayload,
  type WorldSnapshot,
} from '@dw/shared';
import { Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { readMapSources } from '../src/modules/map';
import { type PlayerEntity, WorldService } from '../src/modules/world';
import { logout, registered, RELAXED_AUTH_ENV } from './support/auth-http';
import {
  connectGame,
  emitWithAck,
  type GameClient,
  handshakeAuth,
  sawDespawn,
  sawSpawn,
  sleep,
  tuplesOf,
} from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions, playerWithCharacter } from './support/game-fixtures';
import { signAccessToken, type TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { TcpProxy } from './support/tcp-proxy';
import { listenTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
interface Line {
  msg: string;
  at: number;
  f: Record<string, unknown>;
  /** `phys.y` của entity lúc log `session.linkdead` (kiểm tiền điều kiện ca D-39 cổng). */
  y: number | undefined;
}
interface Joined {
  c: GameClient;
  player: TestPlayer;
  characterId: string;
  eid: number;
  enter: MapEnterPayload;
}

const REPEAT = Math.max(1, Math.floor(Number(process.env.DW_REPEAT ?? '1')) || 1);
const ENV = { ...RELAXED_AUTH_ENV, ...RELAXED_SOCKET_ENV };
const DAWN = (x: number, y = 512): PlayableCharacterOptions => ({ mapId: 'dawn_village', x, y });
const MAPS = createMapRegistry(readMapSources());
const required = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`fixture map: thiếu ${what}`);
  return v;
};
const PORTAL: MapPortal = required(
  MAPS.get('dawn_village').portals.find((p) => p.name === 'to_windy_meadow'),
  'cổng to_windy_meadow',
);
const MEADOW_DEFAULT: MapSpawn = required(findSpawn(MAPS.get('windy_meadow'), 'default'), 'spawn default');
const FROM_DAWN: MapSpawn = required(findSpawn(MAPS.get('windy_meadow'), 'from_dawn_village'), 'spawn from_dawn');
const MEADOW: PlayableCharacterOptions = { mapId: 'windy_meadow', x: MEADOW_DEFAULT.x, y: MEADOW_DEFAULT.y };

const clients: GameClient[] = [];
const worlds: WorldService[] = [];
let lines: Line[] = [];
let t: ListeningApp;
let redis: Redis;

const entityOf = (characterId: string): PlayerEntity | undefined =>
  worlds.map((w) => w.findByCharacter(characterId)).find((e) => e !== undefined);
const lineOf = (msg: string, characterId: string, pred: (l: Line) => boolean = () => true): Line | undefined =>
  lines.find((l) => l.msg === msg && l.f.characterId === characterId && pred(l));
async function waitLine(msg: string, characterId: string, ms = 3_000, pred?: (l: Line) => boolean): Promise<Line> {
  await waitFor(() => Promise.resolve(lineOf(msg, characterId, pred) !== undefined), ms, 10);
  return required(lineOf(msg, characterId, pred), msg);
}
const graceGap = async (characterId: string): Promise<number> => {
  const leave = await waitLine('world.leave', characterId, 12_000, (l) => l.f.cause === 'grace_expired');
  return leave.at - required(lineOf('session.disconnect', characterId), 'session.disconnect').at;
};
const dbRow = (characterId: string) =>
  t.app.get(PrismaService).character.findUniqueOrThrow({
    where: { id: characterId },
    select: { mapId: true, posX: true, posY: true },
  });

function open(app: ListeningApp, auth: Record<string, unknown>, baseUrl = app.baseUrl): GameClient {
  const c = connectGame(baseUrl, auth, { reconnection: false });
  clients.push(c);
  return c;
}
/** Vào game; `ackOnly` = dừng ngay sau ack `map:ready` (không chờ player:stats) để đóng transport sát lúc kích hoạt. */
async function join(app: ListeningApp, opts: PlayableCharacterOptions, baseUrl = app.baseUrl, ackOnly = false) {
  const { player, characterId } = await playerWithCharacter(app.app.get(PrismaService), app.config, opts);
  const c = open(app, handshakeAuth(player, characterId), baseUrl);
  const welcome = (await c.next('session:welcome')) as SessionWelcomePayload;
  const enter = (await c.next('map:enter')) as MapEnterPayload;
  const ack = await emitWithAck(c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
  expect(ack).toEqual({ ok: true });
  if (!ackOnly) await c.next('player:stats');
  const joined: Joined = { c, player, characterId, eid: welcome.you.eid, enter };
  return joined;
}

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp(ENV);
  worlds.push(t.app.get(WorldService));
  redis = new Redis(resolveTestTargets().redisUrl);
});
beforeEach(() => {
  lines = [];
  const record = (m: unknown): void => {
    if (typeof m !== 'object' || m === null || !('msg' in m) || typeof m.msg !== 'string') return;
    const f = m as Record<string, unknown>;
    const y = m.msg === 'session.linkdead' ? entityOf(String(f.characterId))?.phys.y : undefined;
    lines.push({ msg: m.msg, at: Date.now(), f, y });
  };
  vi.spyOn(Logger.prototype, 'log').mockImplementation(record);
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(record);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  redis?.disconnect();
  await t?.close();
});

describe('LINKDEAD và resume', () => {
  it(
    `1. nhảy rồi mất transport: rơi + cờ LINKDEAD với người khác, resume ở giây 5 (×${REPEAT})`,
    async () => {
      for (let round = 0; round < REPEAT; round += 1) {
        const b = await join(t, DAWN(800));
        const a = await join(t, DAWN(600));
        await b.c.waitFor('entity:spawn', (p) => (p as EntitySpawnPayload).entities.some((x) => x.eid === a.eid));
        const from = b.c.log.length;
        await a.c.sendInputs(Buttons.JUMP, 1);
        await a.c.waitFor('world:snapshot', (p) => (p as WorldSnapshot)[2][3] < 0);
        a.c.closeTransport();
        const dead = await waitLine('session.linkdead', a.characterId);
        expect(dead.f.reason).toBe('transport close');
        expect(entityOf(a.characterId)).toMatchObject({ lifecycle: 'LINKDEAD', linkdeadUntil: expect.any(Number) });
        const grounded = (f: number): boolean => (f & EntityFlags.GROUNDED) !== 0 && (f & EntityFlags.LINKDEAD) !== 0;
        await waitFor(() => Promise.resolve(grounded(tuplesOf(b.c, a.eid, from).at(-1)?.[4] ?? 0)), 3_000, 20);
        const seen = tuplesOf(b.c, a.eid, from);
        const ys = seen.map((x) => x[2]);
        const apex = ys.indexOf(Math.min(...ys));
        expect(Math.min(...ys)).toBeLessThan(Math.max(...ys) - 20);
        expect(ys.slice(apex).every((y, i, arr) => i === 0 || y >= (arr[i - 1] ?? y))).toBe(true);
        expect(ys.at(-1)).toBe(Math.max(...ys));
        expect(new Set(seen.map((x) => x[1]))).toEqual(new Set([600]));
        expect(seen.some((x) => (x[4] & EntityFlags.LINKDEAD) !== 0)).toBe(true);
        const disconnectAt = required(lineOf('session.disconnect', a.characterId), 'disconnect').at;
        await sleep(Math.max(0, disconnectAt + 5_000 - Date.now()));
        const ram = required(entityOf(a.characterId), 'entity').phys;
        const c2 = open(t, handshakeAuth(a.player, a.characterId));
        const welcome = (await c2.next('session:welcome')) as SessionWelcomePayload;
        expect(welcome.resumed).toBe(true);
        expect(welcome.you.eid).toBe(a.eid);
        const enter = (await c2.next('map:enter')) as MapEnterPayload;
        expect(enter).toMatchObject({ reason: 'resume', mapId: a.enter.mapId, instanceId: a.enter.instanceId });
        expect(enter.spawn).toMatchObject({ x: round2(ram.x), y: round2(ram.y) });
        expect(await emitWithAck(c2.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId })).toEqual(
          { ok: true },
        );
        await c2.waitFor('entity:spawn', (p) => (p as EntitySpawnPayload).entities.some((x) => x.eid === b.eid));
        await c2.next('player:stats');
        await c2.next('world:snapshot');
        c2.socket.emit('move:input', [1, Buttons.RIGHT]);
        await c2.waitFor('world:snapshot', (p) => (p as WorldSnapshot)[1] === 1);
        const after = b.c.log.length;
        await waitFor(
          () => Promise.resolve(tuplesOf(b.c, a.eid, after).some((x) => (x[4] & EntityFlags.LINKDEAD) === 0)),
          3_000,
        );
        expect(sawDespawn(b.c, a.eid)).toBe(false);
        for (const c of clients.splice(0)) c.close();
      }
    },
    30_000 * REPEAT,
  );

  it(
    `2. hết grace → gỡ ở 10 000–10 300 ms, DB = RAM ≤ 1 s, presence xoá, nối lại là đăng nhập mới (×${REPEAT})`,
    async () => {
      for (let round = 0; round < REPEAT; round += 1) {
        const b = await join(t, DAWN(900));
        const a = await join(t, DAWN(700));
        await a.c.sendInputs(Buttons.RIGHT, 6, 50);
        await waitFor(() => Promise.resolve((entityOf(a.characterId)?.phys.x ?? 0) > 720), 3_000);
        await sleep(300);
        a.c.closeTransport();
        await waitLine('session.linkdead', a.characterId);
        const ram = { ...required(entityOf(a.characterId), 'entity').phys };
        const gap = await graceGap(a.characterId);
        const leaveAt = required(lineOf('world.leave', a.characterId), 'leave').at;
        await waitFor(async () => Math.abs((await dbRow(a.characterId)).posX - ram.x) <= 1, 1_000, 25);
        expect(Date.now() - leaveAt).toBeLessThanOrEqual(1_500);
        expect(gap).toBeGreaterThanOrEqual(10_000);
        expect(gap).toBeLessThanOrEqual(10_300);
        await waitFor(() => Promise.resolve(sawDespawn(b.c, a.eid)), 2_000, 20);
        await waitFor(async () => (await redis.exists(`presence:acc:${a.player.accountId}`)) === 0, 1_000, 25);
        expect(await redis.zscore('online:chars', a.characterId)).toBeNull();
        const row = await dbRow(a.characterId);
        const c2 = open(t, handshakeAuth(a.player, a.characterId));
        const { welcome, enter } = await c2.enterWorld();
        expect(welcome.resumed).toBe(false);
        expect(enter).toMatchObject({ reason: 'login', spawn: { x: row.posX, y: row.posY } });
        for (const c of clients.splice(0)) c.close();
      }
    },
    25_000 * REPEAT,
  );
});

describe('D-39 khi LINKDEAD', () => {
  it('3. rơi xuống hố → spawn default của cùng khu, vẫn LINKDEAD, không transfer; resume ở spawn default', async () => {
    // Hố x 3648–3743 có platform một chiều ở y 480–512: đặt dưới platform (y 600) để rơi thẳng xuống đáy map.
    const a = await join(t, { mapId: 'windy_meadow', x: 3700, y: 600 }, t.baseUrl, true);
    a.c.closeTransport();
    expect(a.enter.spawn).toMatchObject({ x: 3700, y: 600 });
    const dead = await waitLine('session.linkdead', a.characterId);
    expect(dead.f.lifecycle, 'setup: closed too late').toBe('LINKDEAD'); // chưa rơi khỏi map khi còn socket
    const atDefault = (): boolean => {
      const e = entityOf(a.characterId);
      return e !== undefined && Math.abs(e.phys.x - MEADOW_DEFAULT.x) < 1 && Math.abs(e.phys.y - MEADOW_DEFAULT.y) < 1;
    };
    await waitFor(() => Promise.resolve(atDefault()), 3_000, 20);
    expect(entityOf(a.characterId)).toMatchObject({
      lifecycle: 'LINKDEAD',
      instance: { instanceId: a.enter.instanceId },
    });
    expect(lineOf('world.transfer', a.characterId)).toBeUndefined();
    const c2 = open(t, handshakeAuth(a.player, a.characterId));
    await c2.next('session:welcome');
    expect(await c2.next('map:enter')).toMatchObject({
      reason: 'resume',
      instanceId: a.enter.instanceId,
      spawn: { x: MEADOW_DEFAULT.x, y: MEADOW_DEFAULT.y },
    });
  });

  it('4. rơi vào cổng khi LINKDEAD → cổng bị bỏ qua, map không đổi', async () => {
    const b = await join(t, DAWN(3000));
    const noticesBefore = b.c.log.filter((e) => e.event === 'system:notice').length;
    const x = Math.round(PORTAL.x + PORTAL.width / 2);
    const a = await join(t, DAWN(x, PORTAL.y - 200), t.baseUrl, true);
    a.c.closeTransport();
    expect(a.enter.spawn).toMatchObject({ x, y: PORTAL.y - 200 });
    const dead = await waitLine('session.linkdead', a.characterId);
    expect(dead.y ?? Number.POSITIVE_INFINITY, 'setup: closed too late').toBeLessThanOrEqual(PORTAL.y);
    expect(lineOf('world.transfer', a.characterId), 'setup: closed too late').toBeUndefined();
    await sleep(2_000);
    expect(entityOf(a.characterId)).toMatchObject({
      instance: { mapId: 'dawn_village', instanceId: a.enter.instanceId },
    });
    expect(lineOf('world.transfer', a.characterId)).toBeUndefined();
    expect(b.c.log.filter((e) => e.event === 'system:notice')).toHaveLength(noticesBefore);
    expect((await dbRow(a.characterId)).mapId).toBe('dawn_village');
    const c2 = open(t, handshakeAuth(a.player, a.characterId));
    await c2.next('session:welcome');
    expect(await c2.next('map:enter')).toMatchObject({ reason: 'resume', mapId: 'dawn_village' });
  });
});

describe('các ngả khác', () => {
  it('5. mất socket lúc LOADING sau cổng → không hiện ở map đích; resume ở map đích + spawn đang chờ (A-286)', async () => {
    const w = await join(t, MEADOW);
    const a = await join(t, DAWN(3700));
    await a.c.sendInputs(Buttons.RIGHT, 30, 50);
    const isPortal = (p: unknown): boolean => (p as MapEnterPayload).reason === 'portal';
    await a.c.waitFor('map:enter', isPortal, 6_000);
    a.c.closeTransport();
    expect((await waitLine('session.linkdead', a.characterId)).f.lifecycle).toBe('LOADING');
    await sleep(800);
    expect(sawSpawn(w.c, a.eid)).toBe(false);
    const c2 = open(t, handshakeAuth(a.player, a.characterId));
    const { enter } = await c2.enterWorld();
    expect(enter).toMatchObject({ reason: 'resume', mapId: 'windy_meadow', spawn: { x: FROM_DAWN.x, y: FROM_DAWN.y } });
    await waitFor(() => Promise.resolve(sawSpawn(w.c, a.eid)), 3_000, 20);
  });

  it('6. message 2 KB → transport đóng, log PAYLOAD_TOO_LARGE, entity LINKDEAD (không gỡ) (TC-P1-AC-04)', async () => {
    const a = await join(t, DAWN(500));
    a.c.socket.emit('chat:send', { channel: 'map', text: 'x'.repeat(2_048) });
    await waitFor(() => Promise.resolve(!a.c.socket.connected), 3_000);
    expect((await waitLine('session.linkdead', a.characterId)).f.reason).toBe('transport error');
    expect(lineOf('protocol_violation', a.characterId, (l) => l.f.code === 'PAYLOAD_TOO_LARGE')).toBeDefined();
    await sleep(1_000);
    expect(entityOf(a.characterId)).toMatchObject({ lifecycle: 'LINKDEAD' });
    expect(lineOf('world.leave', a.characterId)).toBeUndefined();
  });

  it('7. nhân vật khác đăng nhập khi X đang LINKDEAD → takeover: X lưu + gỡ ngay, không kick, presence trỏ Y', async () => {
    const b = await join(t, DAWN(1200));
    const a = await join(t, DAWN(1000));
    const { id: other } = await createPlayableCharacter(t.app.get(PrismaService), a.player.accountId);
    a.c.closeTransport();
    await waitLine('session.linkdead', a.characterId);
    const c2 = open(t, handshakeAuth(a.player, other));
    const { welcome } = await c2.enterWorld();
    expect(welcome.resumed).toBe(false);
    expect((await waitLine('world.leave', a.characterId)).f.cause).toBe('takeover');
    expect(entityOf(a.characterId)).toBeUndefined();
    await waitFor(() => Promise.resolve(sawDespawn(b.c, a.eid)), 2_000, 20);
    expect(c2.log.some((e) => e.event === 'kicked')).toBe(false);
    await waitFor(async () => (await redis.hget(`presence:acc:${a.player.accountId}`, 'characterId')) === other, 2_000);
    await waitFor(async () => (await redis.zscore('online:chars', a.characterId)) === null, 2_000);
    expect(await redis.zscore('online:chars', other)).not.toBeNull();
  });

  it('8. đăng xuất khi đang LINKDEAD → gỡ ngay (revoked), token cũ → AUTH_INVALID (A-290, D-30)', async () => {
    const b = await join(t, DAWN(1500));
    const session = await registered(t.app);
    const { id } = await createPlayableCharacter(t.app.get(PrismaService), session.accountId, DAWN(1400));
    const auth = { token: session.accessToken, characterId: id, protocolVersion: 1, clientVersion: '0.1.0' };
    const c = open(t, auth);
    const { welcome } = await c.enterWorld();
    c.closeTransport();
    await waitLine('session.linkdead', id);
    expect((await logout(t.app, session.refreshToken)).status).toBe(204);
    expect((await waitLine('world.leave', id, 1_000)).f.cause).toBe('revoked');
    await waitFor(() => Promise.resolve(sawDespawn(b.c, welcome.you.eid)), 2_000, 20);
    expect(await open(t, auth).connectError()).toMatchObject({ code: 'AUTH_INVALID' });
  });

  it('9. access token hết hạn giữa phiên không ngắt; nối lại bằng token đó → AUTH_EXPIRED, token mới → resume', async () => {
    const { player, characterId } = await playerWithCharacter(t.app.get(PrismaService), t.config, DAWN(1600));
    const signedAt = Date.now();
    const short = signAccessToken(t.config, { sub: player.accountId, sid: player.sid, role: 'PLAYER' }, 3);
    const auth = handshakeAuth(player, characterId, { token: short });
    const c = open(t, auth);
    await c.enterWorld();
    // Hết hạn thật sau exp (3 s) + lệch đồng hồ cho phép 5 s (ACCESS_TOKEN_CLOCK_TOLERANCE_SEC) + 1 s làm tròn `iat`.
    for (const at of [5_000, 9_200]) {
      await sleep(Math.max(0, signedAt + at - Date.now()));
      const mark = c.log.length;
      await waitFor(() => Promise.resolve(c.log.slice(mark).some((e) => e.event === 'world:snapshot')), 2_000, 20);
      expect(c.socket.connected).toBe(true);
    }
    expect(c.log.some((e) => e.event === 'kicked')).toBe(false);
    c.closeTransport();
    await waitLine('session.linkdead', characterId);
    expect(await open(t, auth).connectError()).toMatchObject({ code: 'AUTH_EXPIRED' });
    const fresh = open(t, handshakeAuth(player, characterId));
    expect(((await fresh.next('session:welcome')) as SessionWelcomePayload).resumed).toBe(true);
  }, 30_000);
});

describe('mất mạng im lặng (SOCKET_PING_INTERVAL_MS=1000, SOCKET_PING_TIMEOUT_MS=1000)', () => {
  let tp: ListeningApp;
  beforeAll(async () => {
    tp = await listenTestApp({ ...ENV, SOCKET_PING_INTERVAL_MS: '1000', SOCKET_PING_TIMEOUT_MS: '1000' });
    worlds.push(tp.app.get(WorldService));
  });
  afterAll(async () => {
    await tp?.close();
  });

  it('10. TcpProxy.freeze → ping timeout ≤ 3 s → LINKDEAD, người khác thấy cờ, gỡ sau 10 000–10 300 ms', async () => {
    const proxy = new TcpProxy('127.0.0.1', Number(new URL(tp.baseUrl).port));
    await proxy.start();
    try {
      const b = await join(tp, DAWN(2100));
      const a = await join(tp, DAWN(2000), `http://127.0.0.1:${proxy.port}`);
      await b.c.waitFor('entity:spawn', (p) => (p as EntitySpawnPayload).entities.some((x) => x.eid === a.eid));
      const frozenAt = Date.now();
      proxy.freeze();
      const dead = await waitLine('session.linkdead', a.characterId, 5_000);
      expect(dead.f.reason).toBe('ping timeout');
      expect(dead.at - frozenAt).toBeLessThanOrEqual(3_000);
      const flagged = (): boolean => ((tuplesOf(b.c, a.eid).at(-1)?.[4] ?? 0) & EntityFlags.LINKDEAD) !== 0;
      await waitFor(() => Promise.resolve(flagged()), 2_000, 20);
      const gap = await graceGap(a.characterId);
      expect(gap).toBeGreaterThanOrEqual(10_000);
      expect(gap).toBeLessThanOrEqual(10_300);
      await waitFor(() => Promise.resolve(sawDespawn(b.c, a.eid)), 2_000, 20);
    } finally {
      await proxy.stop();
    }
  }, 30_000);
});
