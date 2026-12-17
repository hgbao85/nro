// P1-26, NT1-49 (PROTOCOL.md mục 2.2, 2.3, 2.7; A-193, A-196, A-210, A-212): handshake namespace `/game` qua cả
// websocket và polling. Mọi lần từ chối: đúng mã, không có event S→C nào trong 300 ms, `socket.active === false`,
// không có presence, không có entity. Thành công: `session:welcome` rồi `map:enter`, presence đủ trường.
import { type ConnectErrorData, PROTOCOL_VERSION, type SessionWelcomePayload } from '@dw/shared';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis';
import { PendingRevocations } from '../src/modules/auth';
import { AccountLocks, WorldService } from '../src/modules/world';
import { logout, registered, RELAXED_AUTH_ENV } from './support/auth-http';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { createPlayableCharacter, type PlayerWithCharacter, playerWithCharacter } from './support/game-fixtures';
import { signAccessToken } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { TcpProxy } from './support/tcp-proxy';
import { listenTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';
import { waitFor } from './support/wait-for';

type Transport = 'websocket' | 'polling';
type ListeningApp = TestApp & { baseUrl: string };

const ENV = { ...RELAXED_AUTH_ENV, ...RELAXED_SOCKET_ENV };
const presenceKey = (accountId: string): string => `presence:acc:${accountId}`;
const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');

let main: ListeningApp;
let redis: Redis;
const clients: GameClient[] = [];

beforeAll(async () => {
  await resetTestData();
  main = await listenTestApp(ENV);
  redis = new Redis(resolveTestTargets().redisUrl);
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  redis?.disconnect();
  await main?.close();
});

const open = (app: ListeningApp, auth: Record<string, unknown> | undefined, transport: Transport): GameClient => {
  const c = connectGame(app.baseUrl, auth, { transports: [transport] });
  clients.push(c);
  return c;
};
const seed = (
  app: ListeningApp = main,
  opts: Parameters<typeof playerWithCharacter>[2] = {},
): Promise<PlayerWithCharacter> => playerWithCharacter(app.app.get(PrismaService), app.config, opts);

/** Từ chối đúng mã; 300 ms không có event; client không tự nối lại; không presence, không entity. */
async function expectRejected(
  c: GameClient,
  code: string,
  accountId?: string,
  app: ListeningApp = main,
): Promise<ConnectErrorData> {
  const err = await c.connectError();
  expect(err.code).toBe(code);
  expect(err.message.length).toBeGreaterThan(0);
  await sleep(300);
  expect(c.log).toEqual([]);
  expect(c.socket.active).toBe(false);
  if (accountId !== undefined) {
    expect(await redis.exists(presenceKey(accountId))).toBe(0);
    expect(
      app.app
        .get(WorldService)
        .findByAccount(accountId)
        .map((e) => e.eid),
    ).toEqual([]);
  }
  return err;
}

describe.each<[Transport]>([['websocket'], ['polling']])('handshake qua %s', (transport) => {
  it('thành công: session:welcome rồi map:enter, presence đủ trường + PTTL + online:chars', async () => {
    const { player, characterId } = await seed();
    const c = open(main, handshakeAuth(player, characterId), transport);
    const welcome = (await c.next('session:welcome')) as SessionWelcomePayload;
    const enter = await c.next('map:enter');
    expect(c.log.slice(0, 2).map((e) => e.event)).toEqual(['session:welcome', 'map:enter']);
    expect(welcome).toMatchObject({
      protocolVersion: PROTOCOL_VERSION,
      tickRate: 20,
      snapshotEveryNTicks: main.config.SNAPSHOT_EVERY_N_TICKS,
      resumed: false,
      you: { characterId, race: 'HUMAN', level: 1 },
      limits: { chatMaxLen: 200, chatRateCount: 5, chatRateWindowMs: 10_000, inputMaxPerSec: 30 },
    });
    expect(typeof welcome.tick).toBe('number');
    expect(welcome.you.eid).toBeGreaterThan(0);
    expect(enter).toMatchObject({
      reason: 'login',
      mapId: 'dawn_village',
      instanceId: 'dawn_village:1',
      mapVersion: 1,
    });
    await waitFor(async () => (await redis.exists(presenceKey(player.accountId))) === 1, 3_000);
    expect(await redis.hgetall(presenceKey(player.accountId))).toMatchObject({
      instanceId: main.config.GAME_INSTANCE_ID,
      socketId: c.socket.id,
      characterId,
      mapId: 'dawn_village',
    });
    const pttl = await redis.pttl(presenceKey(player.accountId));
    expect(pttl).toBeGreaterThan(0);
    expect(pttl).toBeLessThanOrEqual(60_000);
    expect(await redis.zscore('online:chars', characterId)).not.toBeNull();
  });

  it('thiếu token, token ngắn/rác, sai khoá ký, alg none → AUTH_INVALID; hết hạn → AUTH_EXPIRED', async () => {
    const { player, characterId } = await seed();
    const claims = { sub: player.accountId, sid: player.sid, role: 'PLAYER' as const };
    const now = Math.floor(Date.now() / 1000);
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ token: undefined }, 'AUTH_INVALID'],
      [{ token: 'abc' }, 'AUTH_INVALID'],
      [{ token: 'x'.repeat(64) }, 'AUTH_INVALID'],
      [
        { token: signAccessToken({ JWT_ACCESS_SECRET: 'k'.repeat(48), ACCESS_TOKEN_TTL_SEC: 900 }, claims) },
        'AUTH_INVALID',
      ],
      [
        { token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, iat: now, exp: now + 900 })}.` },
        'AUTH_INVALID',
      ],
      [{ token: signAccessToken(main.config, claims, -60) }, 'AUTH_EXPIRED'],
    ];
    for (const [over, code] of cases) {
      await expectRejected(open(main, handshakeAuth(player, characterId, over), transport), code, player.accountId);
    }
  });

  it('phiên đã đăng xuất (POST /api/auth/logout) → AUTH_INVALID', async () => {
    const session = await registered(main.app);
    const { id } = await createPlayableCharacter(main.app.get(PrismaService), session.accountId);
    expect((await logout(main.app, session.refreshToken)).status).toBe(204);
    const auth = {
      token: session.accessToken,
      characterId: id,
      protocolVersion: PROTOCOL_VERSION,
      clientVersion: '0.1.0',
    };
    await expectRejected(open(main, auth, transport), 'AUTH_INVALID', session.accountId);
  });

  it('sid đang chờ ghi Redis (PendingRevocations) dù key Redis không có → AUTH_INVALID', async () => {
    const { player, characterId } = await seed();
    main.app.get(PendingRevocations).add(player.sid, Date.now() + 60_000);
    await redis.del(`auth:revoked:sid:${player.sid}`);
    await expectRejected(open(main, handshakeAuth(player, characterId), transport), 'AUTH_INVALID', player.accountId);
  });

  it('đang nạp lại danh sách thu hồi lúc khởi động → INTERNAL; nạp xong → vào được', async () => {
    const { player, characterId } = await seed();
    const pending = main.app.get(PendingRevocations);
    pending.beginReload(Date.now());
    try {
      await expectRejected(open(main, handshakeAuth(player, characterId), transport), 'INTERNAL', player.accountId);
    } finally {
      pending.finishReload();
    }
    await open(main, handshakeAuth(player, characterId), transport).next('session:welcome');
  });

  it('protocolVersion 2, clientVersion 0.0.9, thiếu auth → PROTOCOL_MISMATCH (A-193)', async () => {
    const { player, characterId } = await seed();
    await expectRejected(
      open(main, handshakeAuth(player, characterId, { protocolVersion: 2 }), transport),
      'PROTOCOL_MISMATCH',
      player.accountId,
    );
    await expectRejected(
      open(main, handshakeAuth(player, characterId, { clientVersion: '0.0.9' }), transport),
      'PROTOCOL_MISMATCH',
      player.accountId,
    );
    await expectRejected(open(main, undefined, transport), 'PROTOCOL_MISMATCH');
  });

  it('characterId không phải UUID, của tài khoản khác, hoặc đã xoá → CHARACTER_NOT_FOUND', async () => {
    const prisma = main.app.get(PrismaService);
    const a = await seed();
    const b = await seed();
    await prisma.character.update({
      where: { id: b.characterId },
      data: { deletedAt: new Date(), nameNormalized: null },
    });
    await expectRejected(
      open(main, handshakeAuth(a.player, 'not-a-uuid'), transport),
      'CHARACTER_NOT_FOUND',
      a.player.accountId,
    );
    await expectRejected(
      open(main, handshakeAuth(a.player, b.characterId), transport),
      'CHARACTER_NOT_FOUND',
      a.player.accountId,
    );
    await expectRejected(
      open(main, handshakeAuth(b.player, b.characterId), transport),
      'CHARACTER_NOT_FOUND',
      b.player.accountId,
    );
  });

  it('tài khoản BANNED: JWT hợp lệ → ACCOUNT_BANNED; JWT sai → AUTH_INVALID', async () => {
    const { player, characterId } = await seed();
    await main.app.get(PrismaService).account.update({ where: { id: player.accountId }, data: { status: 'BANNED' } });
    await expectRejected(open(main, handshakeAuth(player, characterId), transport), 'ACCOUNT_BANNED', player.accountId);
    await expectRejected(
      open(main, handshakeAuth(player, characterId, { token: 'y'.repeat(64) }), transport),
      'AUTH_INVALID',
      player.accountId,
    );
  });

  it('transport đóng trong lúc handshake còn chờ → không entity, không presence (guard hành vi nội bộ Socket.IO)', async () => {
    const { player, characterId } = await seed();
    let release: () => void = () => undefined;
    const held = main.app
      .get(AccountLocks)
      .runExclusive(player.accountId, () => new Promise<void>((r) => (release = r)));
    const c = open(main, handshakeAuth(player, characterId), transport);
    await sleep(500); // handshake đã qua bước 0–3 và đang chờ khoá tài khoản
    c.close();
    await sleep(200);
    release();
    await held;
    await sleep(800);
    expect(
      main.app
        .get(WorldService)
        .findByAccount(player.accountId)
        .map((e) => e.eid),
    ).toEqual([]);
    expect(await redis.exists(presenceKey(player.accountId))).toBe(0);
    expect(await redis.zscore('online:chars', characterId)).toBeNull();
  });

  describe('MAINTENANCE_MODE=true', () => {
    let app: ListeningApp;
    beforeAll(async () => {
      app = await listenTestApp({ ...ENV, MAINTENANCE_MODE: 'true' });
    });
    afterAll(async () => {
      await app?.close();
    });

    it('PLAYER, MODERATOR, GM → MAINTENANCE; ADMIN → session:welcome (D-14)', async () => {
      for (const role of ['PLAYER', 'MODERATOR', 'GM'] as const) {
        const p = await seed(app, { role });
        await expectRejected(
          open(app, handshakeAuth(p.player, p.characterId), transport),
          'MAINTENANCE',
          p.player.accountId,
          app,
        );
      }
      const admin = await seed(app, { role: 'ADMIN' });
      await open(app, handshakeAuth(admin.player, admin.characterId), transport).next('session:welcome');
    });
  });

  describe('sức chứa 1 người, 1 khu mỗi map', () => {
    let app: ListeningApp;
    beforeAll(async () => {
      app = await listenTestApp({ ...ENV, MAP_INSTANCE_CAPACITY: '1', MAX_INSTANCES_PER_MAP: '1' });
    });
    afterAll(async () => {
      await app?.close();
    });

    it('đã có một người ở dawn_village → người thứ hai SERVER_FULL', async () => {
      const a = await seed(app);
      const first = open(app, handshakeAuth(a.player, a.characterId), transport);
      await first.next('map:enter');
      const b = await seed(app);
      await expectRejected(
        open(app, handshakeAuth(b.player, b.characterId), transport),
        'SERVER_FULL',
        b.player.accountId,
        app,
      );
      first.close();
      await waitFor(
        () => Promise.resolve(app.app.get(WorldService).findByAccount(a.player.accountId).length === 0),
        3_000,
      );
    });
  });

  describe('giới hạn kết nối 2/phút (D-28)', () => {
    let app: ListeningApp;
    beforeAll(async () => {
      app = await listenTestApp({
        ...ENV,
        RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT: '2',
        RL_SOCKET_CONNECT_PER_MIN_PER_IP: '2',
      });
    });
    afterAll(async () => {
      await app?.close();
      await redis.del('rl:socket_ip:127.0.0.1');
    });

    it('lần thứ ba của cùng IP → RATE_LIMITED + retryAfterMs > 0', async () => {
      await redis.del('rl:socket_ip:127.0.0.1');
      await expectRejected(open(app, undefined, transport), 'PROTOCOL_MISMATCH');
      await expectRejected(open(app, undefined, transport), 'PROTOCOL_MISMATCH');
      const err = await expectRejected(open(app, undefined, transport), 'RATE_LIMITED');
      expect(err.retryAfterMs).toBeGreaterThan(0);
      await redis.del('rl:socket_ip:127.0.0.1');
    });

    it('lần thứ ba của cùng tài khoản → RATE_LIMITED + retryAfterMs > 0', async () => {
      await redis.del('rl:socket_ip:127.0.0.1');
      const { player } = await seed(app);
      const auth = handshakeAuth(player, 'not-a-uuid');
      await expectRejected(open(app, auth, transport), 'CHARACTER_NOT_FOUND', player.accountId, app);
      await expectRejected(open(app, auth, transport), 'CHARACTER_NOT_FOUND', player.accountId, app);
      await redis.del('rl:socket_ip:127.0.0.1');
      const err = await expectRejected(open(app, auth, transport), 'RATE_LIMITED', player.accountId, app);
      expect(err.retryAfterMs).toBeGreaterThan(0);
      await redis.del('rl:socket_ip:127.0.0.1');
    });
  });

  describe('Redis qua TcpProxy', () => {
    let app: ListeningApp;
    let proxy: TcpProxy;
    let port: number;
    beforeAll(async () => {
      const target = new URL(resolveTestTargets().redisUrl);
      proxy = new TcpProxy(target.hostname, Number(target.port || 6379));
      port = await proxy.start(0);
      app = await listenTestApp({ ...ENV, REDIS_URL: `redis://127.0.0.1:${port}/1` });
    });
    afterAll(async () => {
      await app?.close();
      await proxy?.stop();
    });

    it('Redis mất → INTERNAL (fail-closed, A-51); có lại → vào được', async () => {
      const ready = (): Promise<boolean> => Promise.resolve(app.app.get(RedisService).isReady);
      await waitFor(ready, 10_000);
      const p = await seed(app);
      await proxy.stop();
      await waitFor(async () => !(await ready()), 5_000);
      await expectRejected(
        open(app, handshakeAuth(p.player, p.characterId), transport),
        'INTERNAL',
        p.player.accountId,
        app,
      );
      await proxy.start(port);
      await waitFor(ready, 15_000, 250);
      await open(app, handshakeAuth(p.player, p.characterId), transport).next('session:welcome');
    });
  });
});
