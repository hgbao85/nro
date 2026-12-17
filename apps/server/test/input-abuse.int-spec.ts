// NT1-28 phần input trên socket thật (QA TC-P1-AC-01..13; D-08, D-35, D-36; PROTOCOL.md mục 3.2–3.6, 7.1–7.2):
// token bucket `move:input` → RATE_LIMITED (vi phạm tính ≤ 1 lần/1000 ms, lần gộp ghi vào `suppressed`), tràn hàng đợi
// 20 bỏ input cũ nhất lặng lẽ, vượt ngân sách liên tục quá 2 s → INPUT_OVER_BUDGET, flood 1000 input/s trong 10 s ở
// `windy_meadow` (spawn `from_dawn_village`, ngay sau ack `map:ready`) đi ≤ 2310 px với lượt đối chứng 20 input/s
// ≥ 2090 px, ngưỡng mặc định kick ở giây 5–6, phát lại seq không thêm quãng đường, `__proto__` → UNKNOWN_EVENT kèm log
// có cấu trúc đủ trường, biên 1024/1025 byte. Phần còn lại của NT1-28 (cổng trạng thái D-29/D-36, allowlist, zod,
// 10 vi phạm → kick + audit) ở anti-abuse.int-spec.ts; 2 KB → LINKDEAD ở reconnect.int-spec.ts; portal 10/10 không bị
// kick ở e2e world-portal.spec.ts.
import { performance } from 'node:perf_hooks';
import {
  Buttons,
  createMapRegistry,
  type ErrorPayload,
  findSpawn,
  INPUT_BUCKET_CAPACITY,
  INPUT_QUEUE_MAX,
  MAX_INPUTS_PER_TICK,
  RUN_SPEED,
  SOCKET_MAX_PAYLOAD_BYTES,
  SOCKET_NAMESPACE,
  type WorldSnapshot,
} from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit';
import { readMapSources } from '../src/modules/map';
import { MetricsService } from '../src/modules/world';
import { connectGame, emitWithAck, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { type PlayableCharacterOptions, playerWithCharacter } from './support/game-fixtures';
import { sendAtRate } from './support/input-rate';
import { resetTestData } from './support/reset-test-data';
import { startStallProbe } from './support/snapshot-rate';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { spyViolationRecords } from './support/violation-records';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
/** Dòng log warn: `at` = Date.now() (như `LoggedEvent.at`), `mono` = performance.now() (như GAME_CLOCK của server). */
interface WarnLine {
  at: number;
  mono: number;
  f: Record<string, unknown>;
}
interface Joined {
  c: GameClient;
  accountId: string;
  characterId: string;
  spawnX: number;
}

const FROM_DAWN = findSpawn(createMapRegistry(readMapSources()).get('windy_meadow'), 'from_dawn_village');
if (FROM_DAWN === undefined) throw new Error('windy_meadow thiếu spawn from_dawn_village');
const MEADOW_EDGE: PlayableCharacterOptions = { mapId: 'windy_meadow', x: FROM_DAWN.x, y: FROM_DAWN.y };
/** NT1-28: 220 × 10 × 1,05 = 2310 px trong 10 s; lượt đối chứng phải đi ≥ 220 × 10 × 0,95 = 2090 px. */
const FLOOD_MS = 10_000;
const FLOOD_MAX_PX = RUN_SPEED * (FLOOD_MS / 1_000) * 1.05;
const CONTROL_MIN_PX = RUN_SPEED * (FLOOD_MS / 1_000) * 0.95;
/** Vi phạm tính ở giờ nhận (RATE_LIMITED): dòng log ghi ngay sau mốc `now` dùng để gộp, hai mốc lệch nhau ≈ 1 ms. */
const MONO_SLACK_MS = 1;

const clients: GameClient[] = [];
let warns: WarnLine[] = [];
let def: ListeningApp;
let hi: ListeningApp;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const errorsOf = (c: GameClient): ErrorPayload[] =>
  c.log.filter((e) => e.event === 'error').map((e) => e.payload as ErrorPayload);
const snapshotsOf = (c: GameClient, from = 0): WorldSnapshot[] =>
  c.log
    .slice(from)
    .filter((e) => e.event === 'world:snapshot')
    .map((e) => e.payload as WorldSnapshot);
const violationsOf = (characterId: string, code?: string): WarnLine[] =>
  warns.filter(
    (w) =>
      w.f.msg === 'protocol_violation' && w.f.characterId === characterId && (code === undefined || w.f.code === code),
  );
/** x của nhân vật mình trong snapshot cuối nhận trước hoặc đúng mốc `atMs`. */
const selfXAt = (c: GameClient, atMs: number): number => {
  const last = c.log.filter((e) => e.event === 'world:snapshot' && e.at <= atMs).at(-1);
  if (last === undefined) throw new Error('chưa có world:snapshot nào');
  return (last.payload as WorldSnapshot)[2][0];
};

/** Vào game và dừng ngay ở ack `map:ready` `{ ok: true }` (D-35: ngân sách bắt đầu từ INPUT_BUDGET_START lúc đó). */
async function join(app: ListeningApp, opts: PlayableCharacterOptions = {}): Promise<Joined> {
  const { player, characterId } = await playerWithCharacter(app.app.get(PrismaService), app.config, opts);
  const c = connectGame(app.baseUrl, handshakeAuth(player, characterId), { reconnection: false });
  clients.push(c);
  await c.next('session:welcome');
  const enter = (await c.next('map:enter')) as { mapId: string; instanceId: string; spawn: { x: number } };
  const ack = await emitWithAck(c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
  expect(ack).toEqual({ ok: true });
  return { c, accountId: player.accountId, characterId, spawnX: enter.spawn.x };
}

beforeAll(async () => {
  await resetTestData();
  def = await listenTestApp(RELAXED_SOCKET_ENV);
  hi = await listenTestApp({ ...RELAXED_SOCKET_ENV, VIOLATION_KICK_COUNT: '1000' });
});
beforeEach(() => {
  warns = [];
  vi.spyOn(Logger.prototype, 'warn').mockImplementation((m: unknown) => {
    if (isRecord(m)) warns.push({ at: Date.now(), mono: performance.now(), f: m });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  await hi?.close();
  await def?.close();
});

describe('token bucket, hàng đợi, ngân sách (D-35, ngưỡng mặc định)', () => {
  it('70 input liền: từ gói 61 bị bỏ với error RATE_LIMITED; vi phạm tính ≤ 1 lần/1000 ms, lần gộp vào suppressed', async () => {
    const j = await join(def);
    await j.c.sendInputs(0, INPUT_BUCKET_CAPACITY + 10, 0);
    expect(await j.c.next('error')).toMatchObject({ code: 'RATE_LIMITED', event: 'move:input' });
    const firstAt = violationsOf(j.characterId, 'RATE_LIMITED')[0]?.at ?? 0;

    // Ngay sau đó (< 1000 ms kể từ lần được tính): bị gộp, không error mới, không dòng log mới.
    const lastSeq = await j.c.sendInputs(0, 30, 0);
    await sleep(150);
    expect(errorsOf(j.c)).toHaveLength(1);
    expect(violationsOf(j.characterId)).toHaveLength(1);

    // 60 token đầu được nhận; phần đuôi bị bỏ (chỉ vài token nạp lại kịp trong lúc gửi).
    await sleep(1_000); // hàng đợi (≤ 20 input, 3 input mỗi tick) đã xử lý xong
    const acked = snapshotsOf(j.c).at(-1)?.[1] ?? 0;
    expect(acked).toBeGreaterThanOrEqual(INPUT_BUCKET_CAPACITY);
    expect(acked).toBeLessThan(lastSeq);

    // ≥ 1000 ms sau: được tính lần hai kèm số lần đã gộp, error gửi lại (≤ 1 lần/giây/mã). Lô vượt sức chứa bucket
    // (bucket không bao giờ giữ quá INPUT_BUCKET_CAPACITY token) nên luôn có input bị bỏ, dù lô tới muộn bao lâu.
    await sleep(Math.max(0, firstAt + 1_100 - Date.now()));
    await j.c.sendInputs(0, INPUT_BUCKET_CAPACITY + 10, 0);
    await waitFor(() => Promise.resolve(violationsOf(j.characterId).length === 2), 2_000, 20);
    const [first, second] = violationsOf(j.characterId, 'RATE_LIMITED');
    expect(first?.f).toMatchObject({ event: 'move:input', suppressed: 0 });
    expect(second?.f.suppressed).toBeGreaterThan(0);
    expect((second?.mono ?? 0) - (first?.mono ?? 0)).toBeGreaterThanOrEqual(1_000 - MONO_SLACK_MS);
    await sleep(100);
    expect(errorsOf(j.c).map((e) => e.code)).toEqual(['RATE_LIMITED', 'RATE_LIMITED']);
  });

  it('25 input trong một tick: tràn hàng đợi bỏ input cũ nhất, không error, không vi phạm; ackSeq nhảy qua seq bị bỏ', async () => {
    const j = await join(def);
    const metrics = def.app.get(MetricsService);
    const dropsBefore = metrics.inputQueueDrops;
    const from = j.c.log.length;
    const lastSeq = await j.c.sendInputs(0, INPUT_QUEUE_MAX + 5, 0);
    await j.c.waitFor('world:snapshot', (p) => (p as WorldSnapshot)[1] === lastSeq, 3_000);
    await sleep(200);
    const drops = metrics.inputQueueDrops - dropsBefore;
    expect(drops).toBeGreaterThanOrEqual(1);
    expect(drops).toBeLessThanOrEqual(5);
    expect(errorsOf(j.c)).toEqual([]);
    expect(violationsOf(j.characterId)).toEqual([]);
    // Mỗi tick xử lý ≤ 3 input; ackSeq tăng quá 3 giữa hai snapshot liền nhau nghĩa là seq cũ nhất đã bị bỏ qua.
    // Mốc đầu là 0: trước lô này socket chưa gửi input nào.
    const acks = [0, ...snapshotsOf(j.c, from).map((s) => s[1])];
    const steps = acks.slice(1).map((a, i) => a - (acks[i] ?? 0));
    expect(steps.every((d) => d >= 0)).toBe(true);
    expect(Math.max(...steps)).toBeGreaterThan(MAX_INPUTS_PER_TICK);
  });

  it('40 input/s đều: vượt ngân sách liên tục hơn 2 s → error INPUT_OVER_BUDGET, chưa có RATE_LIMITED', async () => {
    const j = await join(def);
    const run = await sendAtRate(j.c, 0, 40, 6_000, { stop: () => errorsOf(j.c).length > 0 });
    expect(errorsOf(j.c)).toEqual([
      { code: 'INPUT_OVER_BUDGET', message: expect.any(String) as string, event: 'move:input' },
    ]);
    const errorAt = j.c.log.find((e) => e.event === 'error')?.at ?? 0;
    expect(errorAt - run.startedAt).toBeGreaterThan(2_000);
    expect(errorAt - run.startedAt).toBeLessThan(6_000); // bucket chỉ cạn sau 60 / (40 − 30) = 6 s
    expect(violationsOf(j.characterId)).toHaveLength(1);
    expect(violationsOf(j.characterId)[0]?.f).toMatchObject({ code: 'INPUT_OVER_BUDGET', event: 'move:input' });
  });

  it('flood 1000 input/s, ngưỡng mặc định → kicked PROTOCOL_VIOLATION ở giây 5–6; audit đếm cả hai mã', async () => {
    const j = await join(def, MEADOW_EDGE);
    const kicked = (): boolean => j.c.log.some((e) => e.event === 'kicked');
    const records = spyViolationRecords();
    const probe = startStallProbe();
    const run = await sendAtRate(j.c, Buttons.RIGHT, 1_000, 12_000, { stop: kicked });
    await waitFor(() => Promise.resolve(kicked()), 2_000, 20);
    const stalledMs = probe.stop().reduce((n, x) => n + x.to - x.from, 0);
    const kick = j.c.log.find((e) => e.event === 'kicked');
    expect(kick?.payload).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    // Sớm nhất ≈ 5,06 s (RATE_LIMITED ở 0,06 / 1,06 … 5,06 s; INPUT_OVER_BUDGET từ ≈ 2,2 s, mỗi giây một lần). Tiến trình
    // test (chung event loop với server) bị treo thì server không đếm được trong lúc treo: mốc 6 s cộng đúng thời gian treo.
    const kickMs = (kick?.at ?? 0) - run.startedAt;
    const fmt = (w: WarnLine): string => `${String(w.f.code)}@${w.at - run.startedAt}+${String(w.f.suppressed)}`;
    const seen = violationsOf(j.characterId).map(fmt).join(' '); // mã@ms từ lúc gửi+số lần bị gộp trước đó
    const note = `kick sau ${kickMs} ms, tiến trình treo ${stalledMs} ms; vi phạm: ${seen}`;
    expect(kickMs, note).toBeGreaterThanOrEqual(5_000);
    expect(kickMs, note).toBeLessThanOrEqual(6_000 + stalledMs);
    expect(kickMs, note).toBeLessThan(10_000);
    // ≤ 1 lần/1000 ms mỗi mã theo mốc server dùng để gộp (PROTOCOL.md 3.5; INPUT_OVER_BUDGET: giờ tick, không giờ log).
    for (const code of ['RATE_LIMITED', 'INPUT_OVER_BUDGET']) {
      const { count, minGapMs } = records.spacingOfKicked(code);
      expect(count, `${code}: ${note}`).toBeGreaterThanOrEqual(1);
      expect(minGapMs, `${code}: ${note}`).toBeGreaterThanOrEqual(1_000);
    }
    await def.app.get(AuditService).flush();
    const audit = await def.app
      .get(PrismaService)
      .auditLog.findFirst({ where: { action: 'session.kick', targetId: j.accountId } });
    const meta = audit?.metadata as { reason?: string; counts?: Record<string, number> } | undefined;
    expect(meta?.reason).toBe('PROTOCOL_VIOLATION');
    const counts = meta?.counts ?? {};
    expect(counts.RATE_LIMITED).toBeGreaterThanOrEqual(1);
    expect(counts.INPUT_OVER_BUDGET).toBeGreaterThanOrEqual(1);
    expect((counts.RATE_LIMITED ?? 0) + (counts.INPUT_OVER_BUDGET ?? 0)).toBe(10);
  }, 30_000);
});

describe('quãng đường và phát lại (VIOLATION_KICK_COUNT=1000)', () => {
  it('windy_meadow từ from_dawn_village, giữ RIGHT 10 s: 1000 input/s ≤ 2310 px; đối chứng 20 input/s ≥ 2090 px', async () => {
    const control = await join(hi, MEADOW_EDGE);
    const flood = await join(hi, MEADOW_EDGE); // bắt đầu gửi ngay sau ack map:ready (ngân sách = INPUT_BUDGET_START)
    expect([control.spawnX, flood.spawnX]).toEqual([FROM_DAWN.x, FROM_DAWN.x]);
    const [f, c] = await Promise.all([
      sendAtRate(flood.c, Buttons.RIGHT, 1_000, FLOOD_MS),
      sendAtRate(control.c, Buttons.RIGHT, 20, FLOOD_MS),
    ]);
    const floodPx = selfXAt(flood.c, f.startedAt + FLOOD_MS) - FROM_DAWN.x;
    const controlPx = selfXAt(control.c, c.startedAt + FLOOD_MS) - FROM_DAWN.x;
    console.info(
      `[chẩn đoán] NT1-28 flood ${f.sent} input → ${floodPx} px; đối chứng ${c.sent} input → ${controlPx} px`,
    );
    expect(controlPx, 'lượt đối chứng phải đi đủ xa thì phép đo mới hợp lệ').toBeGreaterThanOrEqual(CONTROL_MIN_PX);
    expect(floodPx).toBeLessThanOrEqual(FLOOD_MAX_PX);
    expect(flood.c.log.some((e) => e.event === 'kicked')).toBe(false);
    expect(new Set(errorsOf(flood.c).map((e) => e.code))).toEqual(new Set(['RATE_LIMITED', 'INPUT_OVER_BUDGET']));
  }, 40_000);

  it('phát lại lô seq cũ và seq trùng → SEQ_INVALID mỗi gói, x và ackSeq không đổi', async () => {
    const j = await join(hi);
    const lastSeq = await j.c.sendInputs(Buttons.RIGHT, 10, 50);
    await j.c.waitFor('world:snapshot', (p) => (p as WorldSnapshot)[1] === lastSeq, 3_000);
    await sleep(800); // hết hàng đợi, nhân vật đứng yên
    const before = snapshotsOf(j.c).at(-1);
    expect(before?.[2][0]).toBeGreaterThan(j.spawnX);
    const from = j.c.log.length;
    for (let seq = 1; seq <= lastSeq; seq += 1) j.c.socket.emit('move:input', [seq, Buttons.RIGHT]);
    j.c.socket.emit('move:input', [lastSeq, Buttons.RIGHT]);
    expect(await j.c.next('error')).toMatchObject({ code: 'SEQ_INVALID', event: 'move:input' });
    await sleep(600);
    const after = snapshotsOf(j.c, from);
    expect(after.length).toBeGreaterThan(5);
    for (const s of after) {
      expect(s[1]).toBe(lastSeq);
      expect(s[2][0]).toBe(before?.[2][0]);
    }
    expect(violationsOf(j.characterId, 'SEQ_INVALID')).toHaveLength(lastSeq + 1); // SEQ_INVALID không bị gộp
  });
});

describe('log có cấu trúc và biên kích thước (PROTOCOL.md mục 3.4, 3.6)', () => {
  it('emit("__proto__") → error UNKNOWN_EVENT; log protocol_violation có { code, socketId, accountId, characterId, event }', async () => {
    const j = await join(def);
    j.c.socket.emit('__proto__');
    expect(await j.c.next('error')).toMatchObject({ code: 'UNKNOWN_EVENT', event: '__proto__' });
    j.c.socket.emit('move:input', [1, Buttons.RIGHT, 9_999]);
    expect(await j.c.next('error')).toMatchObject({ code: 'INVALID_PAYLOAD', event: 'move:input' });
    const ids = { socketId: j.c.socket.id, accountId: j.accountId, characterId: j.characterId };
    expect(violationsOf(j.characterId, 'UNKNOWN_EVENT')[0]?.f).toMatchObject({ ...ids, event: '__proto__' });
    expect(violationsOf(j.characterId, 'INVALID_PAYLOAD')[0]?.f).toMatchObject({ ...ids, event: 'move:input' });
    // Socket vẫn chơi được: seq 1 chưa bị dùng (gói sai schema không tới handler).
    j.c.socket.emit('move:input', [1, 0]);
    await j.c.waitFor('world:snapshot', (p) => (p as WorldSnapshot)[1] === 1, 3_000);
  });

  it('message đúng 1024 byte được nhận (INVALID_PAYLOAD, còn kết nối); 1025 byte → transport đóng, log PAYLOAD_TOO_LARGE', async () => {
    const j = await join(def);
    // Khung WebSocket mang chuỗi engine.io `4` + gói Socket.IO `2/game,[...]`; giới hạn tính trên đúng chuỗi đó.
    const frameOf = (pad: string): string => `42${SOCKET_NAMESPACE},${JSON.stringify(['move:input', [1, 0], pad])}`;
    const padFor = (bytes: number): string => 'p'.repeat(bytes - Buffer.byteLength(frameOf(''), 'utf8'));
    const sizes: number[] = []; // byte thật của gói engine.io mà client tạo (gói `message`: tiền tố `4` + data)
    j.c.socket.io.engine.on('packetCreate', (p: { type: string; data?: unknown }) => {
      if (p.type === 'message' && typeof p.data === 'string') sizes.push(Buffer.byteLength(`4${p.data}`, 'utf8'));
    });

    j.c.socket.emit('move:input', [1, 0], padFor(SOCKET_MAX_PAYLOAD_BYTES));
    expect(await j.c.next('error')).toMatchObject({ code: 'INVALID_PAYLOAD', event: 'move:input' });
    expect(j.c.socket.connected).toBe(true);

    j.c.socket.emit('move:input', [1, 0], padFor(SOCKET_MAX_PAYLOAD_BYTES + 1));
    await waitFor(() => Promise.resolve(!j.c.socket.connected), 3_000, 20);
    await waitFor(() => Promise.resolve(violationsOf(j.characterId, 'PAYLOAD_TOO_LARGE').length === 1), 3_000, 20);
    expect(sizes).toEqual([SOCKET_MAX_PAYLOAD_BYTES, SOCKET_MAX_PAYLOAD_BYTES + 1]);
  });
});
