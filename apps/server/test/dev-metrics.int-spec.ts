// P1-35, NT1-39: `GET /api/dev/metrics` (D-19; PROTOCOL.md mục 6.7, 10.5) trên app thật ở NODE_ENV=development +
// DEV_TOOLS (DB `dragonworld_test`, Redis /1, socket `/game` qua listen(0)). Phần 404 khi tắt cờ nằm ở
// dev-tools.int-spec.ts. Byte được đối chiếu đúng từng byte với số đo phía client (cùng `engineFrameBytes`), và chính
// công thức được đối chiếu với byte TCP thật qua proxy đếm (`startWireTap`): game loop dừng trước khi đọc để không còn
// gói đang bay, chỉ chấp nhận lệch đúng một khung heartbeat engine.io (ping 3 B xuống, pong 7 B lên) nếu nó rơi vào
// lúc so.
import {
  type ApiError,
  Buttons,
  type DevMetricsResponse,
  DevMetricsResponseSchema,
  engineFrameBytes,
} from '@dw/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { GameLoopService } from '../src/modules/world';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { playerWithCharacter } from './support/game-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { devTestConfig, listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';
import { meterWire, startWireTap, type WireCount, type WireTap } from './support/wire-meter';

const PING_DOWN_BYTES = engineFrameBytes(undefined, false);
const PONG_UP_BYTES = engineFrameBytes(undefined, true);
const QUIET_MS = 300;
const ROOM = 'map:dawn_village:1';

let t: TestApp & { baseUrl: string };
let prisma: PrismaService;
const clients: GameClient[] = [];
const taps: WireTap[] = [];

interface Joined {
  c: GameClient;
  wire: WireCount;
  eid: number;
}

const getMetrics = (query = ''): request.Test => request(t.app.getHttpServer()).get(`/api/dev/metrics${query}`);

async function metrics(query = ''): Promise<DevMetricsResponse> {
  const res = await getMetrics(query);
  expect(res.status).toBe(200);
  const parsed = DevMetricsResponseSchema.safeParse(res.body);
  expect(parsed.error).toBeUndefined();
  return res.body as DevMetricsResponse;
}

async function join(baseUrl = t.baseUrl, meterFrom: 'connect' | 'open' = 'connect'): Promise<Joined> {
  const { player, characterId } = await playerWithCharacter(prisma, t.config);
  const c = connectGame(baseUrl, handshakeAuth(player, characterId));
  clients.push(c);
  const wire = meterWire(c.socket, meterFrom);
  const { welcome } = await c.enterWorld();
  return { c, wire, eid: welcome.you.eid };
}

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp({}, { config: devTestConfig(RELAXED_SOCKET_ENV) });
  prisma = t.app.get(PrismaService);
});

afterEach(async () => {
  t.app.get(GameLoopService).start();
  for (const c of clients.splice(0)) c.close();
  await waitFor(async () => {
    const m = await metrics();
    return m.sockets === 0 && m.rooms === 0;
  }, 5_000);
  for (const tap of taps.splice(0)) await tap.close();
});

afterAll(async () => {
  await t?.close();
});

describe('GET /api/dev/metrics (P1-35, NT1-39)', () => {
  it('không cần Bearer: 200, Cache-Control no-store, đúng DevMetricsResponseSchema; chưa ai vào game → 0 socket, 0 khu', async () => {
    const res = await getMetrics();
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(DevMetricsResponseSchema.safeParse(res.body).error).toBeUndefined();
    const m = res.body as DevMetricsResponse;
    expect(m).toMatchObject({ sockets: 0, rooms: 0, entitiesByRoom: {} });
    expect(m.clients).toBeUndefined();
    expect(Number.isNaN(Date.parse(m.sampledAt))).toBe(false);
  });

  it.each([['?clients=2'], ['?verbose=1'], ['?clients=1&clients=1']])(
    'query sai %s → 400 VALIDATION_FAILED',
    async (q) => {
      const res = await getMetrics(q);
      expect(res.status).toBe(400);
      expect((res.body as ApiError).error.code).toBe('VALIDATION_FAILED');
    },
  );

  it('hai người vào game: socket, khu, entity theo room; tick tăng; tickHz = tick đã chạy ÷ giây của cửa sổ', async () => {
    const before = await metrics();
    const a = await join();
    const b = await join();
    await sleep(1_200);
    const m = await metrics();
    expect(m.sockets).toBe(2);
    expect(m.rooms).toBe(1);
    expect(m.entitiesByRoom).toEqual({ [ROOM]: 2 });
    expect(m.totals.ticksRan).toBeGreaterThan(before.totals.ticksRan);
    expect(m.windowMs).toBeGreaterThan(0);
    expect(m.tickCounts.ran).toBeGreaterThan(0);
    // tickHz làm tròn 0.1 trên windowMs chưa làm tròn: lệch tối đa 0.05 + phần do làm tròn windowMs.
    expect(Math.abs(m.tickHz - (m.tickCounts.ran * 1000) / m.windowMs)).toBeLessThanOrEqual(0.06);
    expect(m.tickMs.p99).toBeGreaterThanOrEqual(m.tickMs.p50);
    expect(m.bytesSent.perClientPerSec).toBeGreaterThan(0);
    expect(m.process.rssBytes).toBeGreaterThan(0);
    expect(a.eid).not.toBe(b.eid);
  });

  it('byte và packet của từng client khớp số đo phía client (P1-35), gồm move:input, chat tiếng Việt và snapshot', async () => {
    const loop = t.app.get(GameLoopService);
    const a = await join();
    const b = await join();
    const sent = await a.c.sendInputs(Buttons.RIGHT, 10, 50);
    expect(sent).toBeGreaterThan(0);
    await a.c.sendChat('Chào cả làng, hẹn gặp ở đồng cỏ 🌾');
    await b.c.next('chat:message');
    await sleep(QUIET_MS);
    loop.stop();
    await sleep(QUIET_MS);
    const m = await metrics('?clients=1');
    expect(m.clients).toHaveLength(2);
    for (const { wire, eid } of [a, b]) {
      const server = m.clients?.find((x) => x.eid === eid);
      if (server === undefined) throw new Error(`thiếu số đo của eid ${eid}`);
      expect(Math.abs(server.bytesSent - wire.down)).toBeLessThanOrEqual(PING_DOWN_BYTES);
      expect(Math.abs(server.bytesRecv - wire.up)).toBeLessThanOrEqual(PONG_UP_BYTES);
      expect(Math.abs(server.packetsSent - wire.packetsDown)).toBeLessThanOrEqual(1);
      expect(Math.abs(server.packetsRecv - wire.packetsUp)).toBeLessThanOrEqual(1);
      expect(server.bytesSent).toBeGreaterThan(0);
    }
    const aServer = m.clients?.find((x) => x.eid === a.eid);
    const inputFrame = engineFrameBytes('2/game,["move:input",[1,2]]', true);
    expect(aServer?.bytesRecv ?? 0).toBeGreaterThanOrEqual(10 * inputFrame);
    const perClientDown = m.clients?.reduce((sum, x) => sum + x.bytesSent, 0) ?? 0;
    expect(m.totals.bytesSent).toBeGreaterThanOrEqual(perClientDown);
    expect(m.bytesSent.total).toBe(m.totals.bytesSent);
    expect(m.bytesRecv.total).toBe(m.totals.bytesRecv);
  });

  it('engineFrameBytes = byte khung WebSocket thật trên TCP (sau bắt tay HTTP), cả hai chiều, mọi gói từ gói open', async () => {
    const loop = t.app.get(GameLoopService);
    const tap = await startWireTap(Number(new URL(t.baseUrl).port));
    taps.push(tap);
    const a = await join(`http://127.0.0.1:${tap.port}`, 'open');
    await join(); // người thứ hai để snapshot có entity khác (khung > 125 B, header 4 B)
    await a.c.sendInputs(Buttons.RIGHT, 8, 50);
    await a.c.sendChat('Đường làng sáng sớm 🌅, ai ra đồng cỏ không?');
    await sleep(QUIET_MS);
    loop.stop();
    await sleep(QUIET_MS);
    expect(a.wire.packetsDown).toBeGreaterThan(10);
    expect(Math.abs(tap.down - a.wire.down)).toBeLessThanOrEqual(PING_DOWN_BYTES);
    expect(Math.abs(tap.up - a.wire.up)).toBeLessThanOrEqual(PONG_UP_BYTES);
  });

  it('ngắt kết nối: socket rời danh sách clients, tổng byte và thời gian kết nối không giảm', async () => {
    const a = await join();
    const b = await join();
    await sleep(200);
    const before = await metrics('?clients=1');
    a.c.close();
    await waitFor(async () => {
      const m = await metrics();
      return m.sockets === 1 && m.entitiesByRoom[ROOM] === 1;
    }, 5_000);
    const after = await metrics('?clients=1');
    expect(after.clients?.map((x) => x.eid)).toEqual([b.eid]);
    expect(after.entitiesByRoom).toEqual({ [ROOM]: 1 });
    expect(after.totals.bytesSent).toBeGreaterThanOrEqual(before.totals.bytesSent);
    expect(after.totals.bytesRecv).toBeGreaterThanOrEqual(before.totals.bytesRecv);
    expect(after.totals.clientMs).toBeGreaterThanOrEqual(before.totals.clientMs);
    expect(after.totals.ticksRan).toBeGreaterThanOrEqual(before.totals.ticksRan);
  });
});
