// P1-33 (D-02; ARCHITECTURE.md mục 8.5, 8.6; DATABASE.md mục 11.4; AR-13, AR-14; NT1-31, NT1-51): autosave ngoài tick,
// lưu khi rời và khi hết grace, tắt server êm trong tiến trình, PostgreSQL chết lúc tắt và lúc chơi. Mốc thời gian lấy
// từ phía server (log, `updated_at` do Prisma ghi, spy `saveRuntimeState`); ca "10/10 lần" lặp theo `DW_REPEAT`.
import { Buttons, type KickedPayload, type MapEnterPayload, round2, RUN_SPEED, type WorldSnapshot } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { NestApplicationContext } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../src/infra/config/app-config';
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard';
import { CharacterPersistenceService, type CharacterRuntimeSnapshot } from '../src/modules/character';
import { SHUTDOWN_NOTICE } from '../src/modules/session/socket-messages';
import { GameLoopService, type PlayerEntity, WorldService } from '../src/modules/world';
import { connectGame, emitWithAck, errorCodeOfAck, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions } from './support/game-fixtures';
import { createTestPlayer, type TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { TcpProxy } from './support/tcp-proxy';
import { listenTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
type Player = { player: TestPlayer; characterId: string };
type LogLine = { level: 'log' | 'warn' | 'error'; at: number; fields: Record<string, unknown> };
type SaveCall = { at: number; inTick: boolean; snap: CharacterRuntimeSnapshot; settledAt: number | null };

const REPEAT = Math.max(1, Math.floor(Number(process.env.DW_REPEAT ?? '1')) || 1);
const LAG_BOUND_PX = RUN_SPEED * (1.0 + 0.3); // 1 chu kỳ autosave 1 s + 0,3 s dung sai ghi (D-02, T2.4)
const NEAR_PORTAL = { mapId: 'dawn_village', x: 3700, y: 512 } as const;
const DAWN = (x: number): PlayableCharacterOptions => ({ mapId: 'dawn_village', x, y: 512, facing: 'RIGHT' });
const targets = resolveTestTargets();
const clients: GameClient[] = [];
const logs: LogLine[] = [];
let db: PrismaClient;
let redis: Redis;

function captureLogs(): void {
  for (const level of ['log', 'warn', 'error'] as const) {
    const original = Logger.prototype[level];
    vi.spyOn(Logger.prototype, level).mockImplementation(function (this: Logger, message: unknown, ...rest: unknown[]) {
      if (typeof message === 'object' && message !== null) logs.push({ level, at: Date.now(), fields: { ...message } });
      return original.call(this, message, ...rest);
    });
  }
}
const findLog = (msg: string, characterId: string, extra: (l: LogLine) => boolean = () => true) =>
  logs.find((l) => l.fields.msg === msg && l.fields.characterId === characterId && extra(l));

/** Ghi lại mọi lần `saveRuntimeState` bắt đầu (kèm `GameLoopService.inTick` lúc đó) và lúc xong. */
function spySaves(t: ListeningApp): SaveCall[] {
  const writer = t.app.get(CharacterPersistenceService);
  const loop = t.app.get(GameLoopService);
  const original = writer.saveRuntimeState.bind(writer);
  const calls: SaveCall[] = [];
  vi.spyOn(writer, 'saveRuntimeState').mockImplementation((snap) => {
    const call: SaveCall = { at: Date.now(), inTick: loop.inTick, snap, settledAt: null };
    calls.push(call);
    return original(snap).finally(() => (call.settledAt = Date.now()));
  });
  return calls;
}

async function newPlayer(config: AppConfig, opts: PlayableCharacterOptions): Promise<Player> {
  const player = await createTestPlayer(db, config);
  const { id } = await createPlayableCharacter(db, player.accountId, opts);
  return { player, characterId: id };
}
/** Không tự nối lại; ghi thêm `$disconnect` (lý do ngắt) vào log để kiểm thứ tự. */
function connect(t: ListeningApp, p: Player): GameClient {
  const c = connectGame(t.baseUrl, handshakeAuth(p.player, p.characterId), { reconnection: false });
  c.socket.on('disconnect', (reason: string) => c.log.push({ event: '$disconnect', payload: reason, at: Date.now() }));
  clients.push(c);
  return c;
}
function ram(t: ListeningApp, characterId: string): PlayerEntity {
  const e = t.app.get(WorldService).findByCharacter(characterId);
  if (e === undefined) throw new Error(`không có entity ${characterId} trong RAM`);
  return e;
}
const rowOf = (id: string) =>
  db.character.findUniqueOrThrow({ where: { id }, select: { mapId: true, posX: true, posY: true, updatedAt: true } });
const snapshotsOf = (c: GameClient, from = 0, to = c.log.length): WorldSnapshot[] =>
  c.log.slice(from, to).flatMap((e) => (e.event === 'world:snapshot' ? [e.payload as WorldSnapshot] : []));
const indexOf = (c: GameClient, event: string, pred: (p: unknown) => boolean = () => true): number =>
  c.log.findIndex((e) => e.event === event && pred(e.payload));

/** Nhân vật vào `windy_meadow` qua cổng thật, đi vài bước rồi đứng yên; trả vị trí RAM. */
async function standInMeadow(t: ListeningApp): Promise<{ p: Player; c: GameClient; x: number; y: number }> {
  const p = await newPlayer(t.config, NEAR_PORTAL);
  const c = connect(t, p);
  await c.enterWorld();
  await c.sendInputs(Buttons.RIGHT, 10, 50);
  const enter = (await c.waitFor('map:enter', (m) => (m as MapEnterPayload).reason === 'portal')) as MapEnterPayload;
  expect(enter.mapId).toBe('windy_meadow');
  const ready = { mapId: enter.mapId, instanceId: enter.instanceId };
  expect(errorCodeOfAck(await emitWithAck(c.socket, 'map:ready', ready))).toBe('OK');
  await c.sendInputs(Buttons.RIGHT, 6, 50);
  await c.sendInputs(0, 4, 50);
  await sleep(300);
  const e = ram(t, p.characterId);
  expect([e.instance.mapId, e.lifecycle]).toEqual(['windy_meadow', 'ACTIVE']);
  return { p, c, x: round2(e.phys.x), y: round2(e.phys.y) };
}

/** Dòng DB được ghi (Prisma đặt `updated_at`) ≤ 1 s sau `sinceMs`, ở windy_meadow, đúng vị trí RAM (≤ 1 px). */
async function expectSavedAt(id: string, sinceMs: number, x: number, y: number): Promise<void> {
  await waitFor(async () => (await rowOf(id)).updatedAt.getTime() >= sinceMs, 3_000, 25);
  const row = await rowOf(id);
  expect(row.updatedAt.getTime() - sinceMs).toBeLessThanOrEqual(1_000);
  expect(row.mapId).toBe('windy_meadow');
  expect(Math.abs(row.posX - x)).toBeLessThanOrEqual(1);
  expect(Math.abs(row.posY - y)).toBeLessThanOrEqual(1);
}

/** `app.close('SIGTERM')` (kiểu công khai của INestApplication không khai báo tham số tín hiệu); trả số ms. */
async function closeWithSignal({ app }: ListeningApp): Promise<number> {
  if (!(app instanceof NestApplicationContext)) throw new Error('app không phải NestApplicationContext');
  const started = Date.now();
  await app.close('SIGTERM');
  return Date.now() - started;
}

/** App có DATABASE_URL_TEST đi qua TcpProxy tới PostgreSQL test (dừng proxy = DB chết, không đụng container). */
async function appBehindProxy(env: Readonly<Record<string, string>> = {}) {
  const url = new URL(targets.databaseUrl);
  const proxy = new TcpProxy(url.hostname, Number(url.port || 5432));
  const port = await proxy.start(0);
  [url.hostname, url.port] = ['127.0.0.1', String(port)];
  const t = await listenTestApp({ ...RELAXED_SOCKET_ENV, DATABASE_URL_TEST: url.toString(), ...env });
  return { t, proxy, port };
}

beforeAll(async () => {
  await resetTestData();
  db = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: targets.databaseUrl }));
  redis = new Redis(targets.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
  await redis.connect();
});
beforeEach(() => {
  logs.length = 0;
  captureLogs();
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await db?.$disconnect();
  redis?.disconnect();
});

describe('autosave (AUTOSAVE_INTERVAL_MS=1000)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp({ ...RELAXED_SOCKET_ENV, AUTOSAVE_INTERVAL_MS: '1000' });
  });
  afterAll(async () => {
    await t?.close();
  });

  it('NT1-31: ghi ~1 s một lần, không bao giờ trong tick, DB trễ RAM ≤ 286 px; đứng yên thì không ghi nữa', async () => {
    const saves = spySaves(t);
    const p = await newPlayer(t.config, DAWN(1300));
    const c = connect(t, p);
    await c.enterWorld();
    const mine = (): SaveCall[] => saves.filter((s) => s.snap.characterId === p.characterId);
    let dbX = (await rowOf(p.characterId)).posX;
    const lags: number[] = [];
    const sampler = setInterval(() => {
      const settled = mine().filter((s) => s.settledAt !== null);
      dbX = settled.at(-1)?.snap.posX ?? dbX;
      const e = t.app.get(WorldService).findByCharacter(p.characterId);
      if (e !== undefined) lags.push(e.phys.x - dbX);
    }, 50);
    const holdStart = Date.now();
    while (Date.now() - holdStart < 3_500) {
      await c.sendInputs(Buttons.RIGHT, 1, 0); // giữ RIGHT 3,5 s theo đồng hồ, 1 input / 50 ms
      await sleep(50);
    }
    const holdEnd = Date.now() + 100;
    await sleep(3_700);
    clearInterval(sampler);

    const all = mine();
    expect(all.every((s) => !s.inTick)).toBe(true);
    const during = all.filter((s) => s.at >= holdStart && s.at <= holdEnd);
    const after = all.filter((s) => s.at > holdEnd);
    console.info('[chẩn đoán] autosave +ms', all.map((s) => s.at - holdStart).join(), 'giữ', holdEnd - holdStart);
    expect(during.length).toBeGreaterThanOrEqual(3);
    expect(during.length).toBeLessThanOrEqual(4);
    const gaps = during.slice(1).map((s, i) => s.at - (during[i]?.at ?? 0));
    expect(gaps.filter((gap) => Math.abs(gap - 1_000) > 150)).toEqual([]); // 1000 ± 150 ms
    expect(after.length).toBeLessThanOrEqual(1);
    expect(Math.min(...lags)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...lags)).toBeLessThanOrEqual(LAG_BOUND_PX);
    const overruns = logs.filter((l) => l.fields.msg === 'tick.overrun').map((l) => l.fields);
    if (overruns.length > 0) console.info('[chẩn đoán] tick.overrun trong ca autosave:', JSON.stringify(overruns));
  }, 30_000);
});

describe('lưu khi rời và khi hết grace (NT1-51)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp(RELAXED_SOCKET_ENV);
  });
  afterAll(async () => {
    await t?.close();
  });

  it(`(a)(b) rời ở windy_meadow → DB ≤ 1 s, vào lại đúng map (×${REPEAT})`, { timeout: 30_000 * REPEAT }, async () => {
    for (let round = 0; round < REPEAT; round += 1) {
      const { p, c, x, y } = await standInMeadow(t);
      const at = Date.now();
      c.socket.disconnect();
      await expectSavedAt(p.characterId, at, x, y);
      const again = connect(t, p);
      const { welcome, enter } = await again.enterWorld();
      expect(welcome.resumed).toBe(false);
      expect([enter.mapId, enter.reason]).toEqual(['windy_meadow', 'login']);
      expect(Math.abs(enter.spawn.x - x)).toBeLessThanOrEqual(32);
      expect(Math.abs(enter.spawn.y - y)).toBeLessThanOrEqual(32);
      again.socket.disconnect();
    }
  });

  it(`(c) mất mạng, hết grace → lưu ≤ 1 s sau khi gỡ (×${REPEAT})`, { timeout: 40_000 * REPEAT }, async () => {
    for (let round = 0; round < REPEAT; round += 1) {
      const { p, c, x, y } = await standInMeadow(t);
      c.closeTransport();
      await waitFor(async () => findLog('world.leave', p.characterId) !== undefined, 15_000, 50);
      const leave = findLog('world.leave', p.characterId);
      expect(leave?.fields).toMatchObject({ cause: 'grace_expired', mapId: 'windy_meadow' });
      await expectSavedAt(p.characterId, leave?.at ?? 0, x, y);
    }
  });
});

describe('tắt server êm trong tiến trình (ARCHITECTURE.md mục 8.6)', () => {
  it('notice → chat system → kicked → ngắt; gói sau notice bị từ chối; lưu cả ba; presence, audit', async () => {
    const t = await listenTestApp(RELAXED_SOCKET_ENV);
    let closed = false;
    try {
      const pa = await newPlayer(t.config, DAWN(1300)); // đang chạy
      const pb = await newPlayer(t.config, DAWN(1000)); // đứng yên
      const pc = await newPlayer(t.config, DAWN(700)); // LINKDEAD
      const pd = await newPlayer(t.config, DAWN(500)); // thử kết nối sau thông báo
      const a = connect(t, pa);
      const b = connect(t, pb);
      const cc = connect(t, pc);
      await Promise.all([a.enterWorld(), b.enterWorld(), cc.enterWorld()]);
      cc.closeTransport();
      await waitFor(async () => ram(t, pc.characterId).lifecycle === 'LINKDEAD', 3_000, 25);
      const late: { chat: Promise<unknown> | null; error: { data?: unknown } | null } = { chat: null, error: null };
      const isShutdownNotice = (n: unknown): boolean => (n as { text?: unknown }).text === SHUTDOWN_NOTICE.text;
      b.socket.on('system:notice', (n: unknown) => {
        if (!isShutdownNotice(n) || late.chat !== null) return;
        const ack = emitWithAck(b.socket, 'chat:send', { channel: 'map', text: 'muộn rồi' });
        late.chat = ack.catch((err: unknown) => err);
        const d = connectGame(t.baseUrl, handshakeAuth(pd.player, pd.characterId), { reconnection: false });
        clients.push(d);
        d.socket.on('connect_error', (err: Error & { data?: unknown }) => (late.error = err));
      });
      const deadline = Date.now() + 20_000;
      const moving = (async () => {
        while (indexOf(a, 'system:notice', isShutdownNotice) < 0 && a.socket.connected && Date.now() < deadline) {
          await a.sendInputs(Buttons.RIGHT, 1, 0);
          await sleep(50);
        }
      })();
      await sleep(1_000); // C đã LINKDEAD ≥ 1 s, A đang chạy
      const [bRam, cRam] = [ram(t, pb.characterId).phys, ram(t, pc.characterId).phys];
      const [bx, by, cx, cy] = [bRam.x, bRam.y, cRam.x, cRam.y].map(round2);
      for (const p of [pa, pb, pc]) {
        expect(await redis.exists(`presence:acc:${p.player.accountId}`)).toBe(1);
        expect(await redis.zscore('online:chars', p.characterId)).not.toBeNull();
      }
      const closeMs = await closeWithSignal(t).finally(() => (closed = true));
      await moving;
      expect(closeMs).toBeLessThan(15_000);

      const SIGNIFICANT = new Set(['system:notice', 'chat:message', 'kicked', '$disconnect']);
      for (const c of [a, b]) {
        const notice = indexOf(c, 'system:notice', isShutdownNotice);
        expect(notice).toBeGreaterThanOrEqual(0);
        const tail = c.log.slice(notice).filter((e) => SIGNIFICANT.has(e.event));
        const seen = tail.map((e) => [e.event, e.event === 'kicked' ? (e.payload as KickedPayload).reason : e.payload]);
        expect(seen).toEqual([
          ['system:notice', { kind: 'maintenance', text: SHUTDOWN_NOTICE.text }],
          ['chat:message', { channel: 'system', text: SHUTDOWN_NOTICE.text, ts: expect.any(Number) }],
          ['kicked', 'SERVER_SHUTDOWN'],
          ['$disconnect', 'io server disconnect'],
        ]);
        const lastTick = snapshotsOf(c, 0, notice).at(-1)?.[0] ?? 0;
        for (const s of snapshotsOf(c, notice)) expect(s[0]).toBeLessThanOrEqual(lastTick + 1);
      }
      expect(errorCodeOfAck(await late.chat)).toBe('INTERNAL');
      const violations = logs.filter((l) => l.fields.msg === 'protocol_violation');
      expect(violations.filter((l) => l.fields.characterId === pb.characterId)).toEqual([]);
      await waitFor(async () => late.error !== null, 5_000, 25);
      expect(late.error?.data).toBeUndefined();

      const lastSelfX = snapshotsOf(a).at(-1)?.[2][0] ?? Number.NaN;
      const [rowA, rowB, rowC] = await Promise.all([pa, pb, pc].map((p) => rowOf(p.characterId)));
      expect(Math.abs((rowA?.posX ?? Number.NaN) - lastSelfX)).toBeLessThanOrEqual(11);
      expect([rowB?.posX, rowB?.posY]).toEqual([bx, by]);
      expect([rowC?.posX, rowC?.posY]).toEqual([cx, cy]);
      for (const p of [pa, pb, pc]) {
        expect(await redis.exists(`presence:acc:${p.player.accountId}`)).toBe(0);
        expect(await redis.zscore('online:chars', p.characterId)).toBeNull();
      }
      const kicks = await db.auditLog.findMany({
        where: { action: 'session.kick', actorAccountId: { in: [pa.player.accountId, pb.player.accountId] } },
        select: { actorAccountId: true, metadata: true },
      });
      for (const p of [pa, pb]) {
        const rows = kicks.filter((k) => k.actorAccountId === p.player.accountId);
        expect(rows.map((k) => k.metadata)).toContainEqual(expect.objectContaining({ reason: 'SERVER_SHUTDOWN' }));
      }
    } finally {
      if (!closed) await t.close();
    }
  }, 40_000);
});

describe('PostgreSQL không sẵn sàng (AR-13, AR-14; qua TcpProxy)', () => {
  it('chết lúc tắt: close trong [10 s, 15 s), unsaved_on_shutdown, vẫn kick, dòng DB không đổi', async () => {
    const { t, proxy } = await appBehindProxy();
    let closed = false;
    try {
      const p = await newPlayer(t.config, DAWN(1300));
      const c = connect(t, p);
      await c.enterWorld();
      await c.sendInputs(Buttons.RIGHT, 10, 50);
      await proxy.stop();
      const before = await rowOf(p.characterId);
      const closeMs = await closeWithSignal(t).finally(() => (closed = true));
      expect(closeMs).toBeGreaterThanOrEqual(10_000);
      expect(closeMs).toBeLessThan(15_000);
      const unsaved = findLog('persistence.unsaved_on_shutdown', p.characterId);
      expect(unsaved?.level).toBe('error');
      expect(unsaved?.fields).toMatchObject({ mapId: 'dawn_village', x: expect.any(Number), y: expect.any(Number) });
      const kicked = c.log.find((e) => e.event === 'kicked')?.payload as KickedPayload | undefined;
      expect(kicked?.reason).toBe('SERVER_SHUTDOWN');
      expect(await rowOf(p.characterId)).toEqual(before);
    } finally {
      if (!closed) await t.close();
      await proxy.stop();
    }
  }, 40_000);

  it('chết lúc chơi: không kick, save_failed; rời rồi nối lại → INTERNAL; DB có lại → lưu, vào lại đúng chỗ', async () => {
    const { t, proxy, port } = await appBehindProxy({ AUTOSAVE_INTERVAL_MS: '1000' });
    try {
      const p = await newPlayer(t.config, DAWN(1300));
      const c = connect(t, p);
      await c.enterWorld();
      const initial = await rowOf(p.characterId);
      await proxy.stop();
      const from = c.log.length;
      const moving = c.sendInputs(Buttons.RIGHT, 50, 50); // chơi tiếp ≤ 3 s khi DB chết
      await waitFor(async () => findLog('persistence.save_failed', p.characterId) !== undefined, 3_000, 50);
      await moving;
      await c.sendInputs(0, 4, 50);
      await sleep(300);
      expect(c.log.some((e) => e.event === 'kicked')).toBe(false);
      expect(snapshotsOf(c, from).length).toBeGreaterThanOrEqual(20);
      const e = ram(t, p.characterId);
      const [leaveX, leaveY] = [round2(e.phys.x), round2(e.phys.y)];
      expect(leaveX).toBeGreaterThan(initial.posX);

      c.socket.disconnect();
      await waitFor(async () => t.app.get(WorldService).findByCharacter(p.characterId) === undefined, 3_000, 25);
      const retryAt = Date.now();
      const again = connect(t, p);
      expect((await again.connectError(15_000)).code).toBe('INTERNAL');
      console.info(`[chẩn đoán] nối lại khi DB chết: INTERNAL sau ${Date.now() - retryAt} ms`);
      again.close();

      await proxy.start(port);
      await waitFor(async () => Math.abs((await rowOf(p.characterId)).posX - leaveX) <= 1, 40_000, 250);
      expect(Math.abs((await rowOf(p.characterId)).posY - leaveY)).toBeLessThanOrEqual(1);
      const third = connect(t, p);
      const { welcome, enter } = await third.enterWorld();
      expect(welcome.resumed).toBe(false);
      expect(enter.reason).toBe('login');
      expect(Math.abs(enter.spawn.x - leaveX)).toBeLessThanOrEqual(1);
      expect(Math.abs(enter.spawn.y - leaveY)).toBeLessThanOrEqual(1);
    } finally {
      await t.close();
      await proxy.stop();
    }
  }, 60_000);
});
