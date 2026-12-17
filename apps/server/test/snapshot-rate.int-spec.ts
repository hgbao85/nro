// NT1-27 bằng bộ ghi frame (QA TC-P1-MP-18, TC-P1-AC-17; D-09, D-32; PROTOCOL.md mục 5.11–5.14, 6): ba client ghi mọi
// event S→C trong RECORD_MS (mặc định 12 s; đặt `DW_SNAPSHOT_RECORD_S=60` để chạy đúng 60 s của MP-18): L đứng một mình
// ở windy_meadow (`entities` luôn rỗng), O chạy qua lại và S đứng yên cạnh nhau ở dawn_village.
// "20 ± 1 world:snapshot mỗi giây" và tick bị bỏ khi máy bận (support/snapshot-rate.ts):
// - Theo tick server: mỗi tick server chạy có đúng một snapshot cho mỗi client; chỉ được thiếu tick mà chính scheduler
//   báo bỏ (`GameLoopService.onSkip`: tiến trình treo ≥ 150 ms, ARCHITECTURE.md mục 8.3). Mọi cửa sổ 20 tick không có
//   tick bị bỏ phải có 19–21 snapshot.
// - Theo giờ nhận ở client: mọi cửa sổ 1 s phải có 19–21 snapshot, trừ cửa sổ chạm lúc tiến trình test (chung event loop
//   với server) bị treo quá 1 tick: snapshot dồn sang cửa sổ sau nên cửa sổ đó không đo được nhịp server.
// Cửa sổ bị nhiễu không được tính là đạt: chúng được liệt kê trong báo cáo (annotation `warning` + dòng chẩn đoán), ngưỡng
// 19–21 không nới. Cả lượt ghi: số tick tăng 19–21 mỗi giây theo giờ nhận (scheduler không trôi).
// Mỗi entity có keyframe ≥ 1 lần/giây: S đứng yên chỉ xuất hiện ở snapshot của O khi tới hạn SNAPSHOT_KEYFRAME_TICKS.
// Chỉ trường công khai: không frame nào chứa accountId, email, tên đăng nhập (của ai) hay characterId của người khác.
import {
  Buttons,
  type EntitySpawnPayload,
  EntitySpawnPublicSchema,
  SNAPSHOT_KEYFRAME_TICKS,
  type WorldSnapshot,
  WorldSnapshotStrictSchema,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { GameLoopService } from '../src/modules/world';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { type PlayableCharacterOptions, playerWithCharacter } from './support/game-fixtures';
import { sendAtRate } from './support/input-rate';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import {
  missingTicks,
  skippedBetween,
  type Span,
  startStallProbe,
  tickRateOverRun,
  tickWindows,
  type TimedSnapshot,
  timedSnapshots,
  tupleTicks,
  type WindowCount,
  wallWindows,
} from './support/snapshot-rate';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

const RECORD_S = Math.min(120, Math.max(10, Math.floor(Number(process.env.DW_SNAPSHOT_RECORD_S ?? '12')) || 12));
const RECORD_MS = RECORD_S * 1_000;
const MIN_PER_SEC = 19;
const MAX_PER_SEC = 21;

interface Joined {
  label: string;
  c: GameClient;
  eid: number;
  accountId: string;
  characterId: string;
  /** Chuỗi riêng tư của tài khoản (email, tên đăng nhập) đọc từ DB. */
  secrets: string[];
}

let t: TestApp & { baseUrl: string };
const clients: GameClient[] = [];

async function join(label: string, opts: PlayableCharacterOptions = {}): Promise<Joined> {
  const prisma = t.app.get(PrismaService);
  const { player, characterId } = await playerWithCharacter(prisma, t.config, opts);
  const account = await prisma.account.findUniqueOrThrow({
    where: { id: player.accountId },
    select: { email: true, username: true },
  });
  const c = connectGame(t.baseUrl, handshakeAuth(player, characterId));
  clients.push(c);
  const { welcome } = await c.enterWorld();
  return {
    label,
    c,
    eid: welcome.you.eid,
    accountId: player.accountId,
    characterId,
    secrets: [account.email, account.username],
  };
}

const inRange = (w: WindowCount): boolean => w.count >= MIN_PER_SEC && w.count <= MAX_PER_SEC;
const describeWindows = (ws: readonly WindowCount[]): string =>
  ws.map((w) => `${w.count}${w.disturbed === null ? '' : `*(${w.disturbed})`}`).join(' ');

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp(RELAXED_SOCKET_ENV);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  await t?.close();
});

describe('world:snapshot 20 ± 1 mỗi giây, keyframe, trường công khai (NT1-27)', () => {
  it(`ghi ${RECORD_S} s: một mình, đứng yên, đang chạy`, { timeout: RECORD_MS + 40_000 }, async ({ annotate }) => {
    const l = await join('L', { mapId: 'windy_meadow', x: 336, y: 640 });
    const s = await join('S');
    const o = await join('O');
    await o.c.waitFor('entity:spawn', (p) => (p as EntitySpawnPayload).entities.some((e) => e.eid === s.eid));
    await s.c.waitFor('entity:spawn', (p) => (p as EntitySpawnPayload).entities.some((e) => e.eid === o.eid));
    await sleep(1_000); // S đứng yên ổn định, mọi client đã qua lần kích hoạt

    // Spy giữ nguyên hành vi của onSkip; mỗi lần gọi (k tick bị bỏ, tick mới) ghi lại khoảng tick đã bỏ.
    const onSkip = vi.spyOn(t.app.get(GameLoopService), 'onSkip');
    const probe = startStallProbe();
    const from = new Map(clients.map((c) => [c, c.log.length]));
    const startAt = Date.now();
    let lastSeq = 0;
    for (let i = 0; Date.now() - startAt < RECORD_MS - 1_000; i += 1) {
      if (i === 2) await s.c.sendChat('keyframe');
      const run = await sendAtRate(o.c, i % 2 === 0 ? Buttons.RIGHT : Buttons.LEFT, 20, 1_000);
      lastSeq = run.lastSeq;
    }
    await sleep(Math.max(0, startAt + RECORD_MS - Date.now()));
    const endAt = Date.now();
    const stalls = probe.stop();
    const skipped: Span[] = onSkip.mock.calls.map(([k, tick]) => ({ from: tick - k + 1, to: tick }));
    const snapsOf = (j: Joined): TimedSnapshot[] => timedSnapshots(j.c, from.get(j.c) ?? 0, endAt);

    const notes: string[] = [];
    for (const j of [l, s, o]) {
      const snaps = snapsOf(j);
      expect(snaps.length, j.label).toBeGreaterThan(MIN_PER_SEC * (RECORD_S - 1));
      for (const x of snaps) expect(WorldSnapshotStrictSchema.safeParse(x.s).success, j.label).toBe(true);
      const ticks = snaps.map((x) => x.s[0]);
      expect(
        ticks.every((tick, i) => i === 0 || tick > (ticks[i - 1] ?? tick)),
        `${j.label}: tick tăng ngặt`,
      ).toBe(true);
      expect(missingTicks(snaps, skipped), `${j.label}: tick không có snapshot`).toEqual([]);
      const rate = tickRateOverRun(snaps);
      expect(rate, `${j.label}: tick/s theo giờ nhận`).toBeGreaterThanOrEqual(MIN_PER_SEC);
      expect(rate, `${j.label}: tick/s theo giờ nhận`).toBeLessThanOrEqual(MAX_PER_SEC);

      const byTick = tickWindows(snaps, skipped);
      const byWall = wallWindows(snaps, stalls, endAt);
      for (const w of [...byTick, ...byWall].filter((x) => x.disturbed === null)) {
        expect(inRange(w), `${j.label}: cửa sổ 1 s có ${w.count} snapshot`).toBe(true);
      }
      notes.push(`${j.label} theo tick [${describeWindows(byTick)}] theo giờ nhận [${describeWindows(byWall)}]`);
      if ([...byTick, ...byWall].some((w) => w.disturbed !== null)) {
        await annotate(`NT1-27 ${j.label}: có cửa sổ 1 s bị nhiễu do máy (đánh *), không tính là đạt`, 'warning');
      }
    }
    console.info(`[chẩn đoán] NT1-27 snapshot/giây ${notes.join(' | ')}; tick bị bỏ ${JSON.stringify(skipped)}`);

    // ackSeq: L và S không gửi input → 0; O không giảm và cuối cùng bằng seq cuối đã gửi.
    for (const j of [l, s]) expect(new Set(snapsOf(j).map((x) => x.s[1])), j.label).toEqual(new Set([0]));
    const acks = snapsOf(o).map((x) => x.s[1]);
    expect(acks.every((a, i) => i === 0 || a >= (acks[i - 1] ?? a))).toBe(true);
    await waitFor(
      () =>
        Promise.resolve(
          o.c.log.some((e) => e.event === 'world:snapshot' && (e.payload as WorldSnapshot)[1] === lastSeq),
        ),
      3_000,
    );

    // L một mình: entities luôn rỗng. O thấy S đứng yên: chỉ keyframe, cách nhau ≤ 20 tick (cộng tick bị bỏ nếu có).
    expect(snapsOf(l).every((x) => x.s[3].length === 0)).toBe(true);
    const sTicks = tupleTicks(snapsOf(o), s.eid);
    expect(sTicks.length).toBeGreaterThanOrEqual(RECORD_S - 1);
    expect((sTicks[0] ?? Infinity) - (snapsOf(o)[0]?.s[0] ?? 0)).toBeLessThanOrEqual(SNAPSHOT_KEYFRAME_TICKS);
    for (let i = 1; i < sTicks.length; i += 1) {
      const a = sTicks[i - 1] ?? 0;
      const b = sTicks[i] ?? 0;
      expect(b - a).toBeLessThanOrEqual(SNAPSHOT_KEYFRAME_TICKS + skippedBetween(skipped, a, b));
    }
    const sTuples = snapsOf(o).flatMap((x) => x.s[3].filter((tuple) => tuple[0] === s.eid));
    expect(new Set(sTuples.map((tuple) => JSON.stringify(tuple))).size).toBe(1);

    // D-32: entity:spawn đúng schema công khai; chat chỉ { eid, name } người gửi; không lộ định danh riêng.
    for (const j of [l, s, o]) {
      for (const e of j.c.log.filter((x) => x.event === 'entity:spawn')) {
        for (const entity of (e.payload as EntitySpawnPayload).entities) {
          expect(EntitySpawnPublicSchema.safeParse(entity).success).toBe(true);
        }
      }
      const others = [l, s, o].filter((x) => x !== j);
      const forbidden = [
        j.accountId,
        ...j.secrets,
        ...others.flatMap((x) => [x.accountId, x.characterId, ...x.secrets]),
      ];
      const wire = JSON.stringify(j.c.log.map((e) => [e.event, e.payload]));
      for (const value of forbidden) expect(wire.includes(value), `${j.label} nhận được ${value}`).toBe(false);
    }
    const chat = o.c.log.find(
      (e) => e.event === 'chat:message' && (e.payload as { channel?: unknown }).channel === 'map',
    )?.payload;
    expect(Object.keys(chat as object).sort()).toEqual(['channel', 'from', 'text', 'ts']);
    expect(chat).toMatchObject({ channel: 'map', from: { eid: s.eid }, text: 'keyframe' });
    expect(Object.keys((chat as { from: object }).from).sort()).toEqual(['eid', 'name']);
  });
});
