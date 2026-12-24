// Đồng hồ vẽ RenderClock trong nội suy (D-54, PROTOCOL.md mục 7.4–7.5): mô phỏng tất định như interpolation-system.spec
// (systems/testing/interpolation-sim.ts) với snapshot tới muộn, server khựng làm 2–5 snapshot dồn tới cùng lúc và mẫu
// "run 18" (ba snapshot liền nhau trễ 30/42/43 ms); mẫu D-49 đọc ngay sau `noteSnapshot` cùng `now`. Cộng luật làm mượt
// cú nhảy của đồng hồ vẽ, đọc trực tiếp với đồng hồ giả.
import { AnimId, EntityFlags, RUN_SPEED, TICK_SEC, TILE_SIZE, type EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { RemoteEntityStore } from '../entities/remote-entity-store';
import { CLOCK_JUMP_SMOOTH_PX, INTERP_TELEPORT_PX } from '../game-constants';
import { InterpolationSystem } from './interpolation-system';
import { FakeRenderClock } from './testing/fake-render-clock';
import {
  runInterpolationSim,
  SIM_CLIENT_START,
  simSendAt,
  type SimEntity,
  type SimFrame,
} from './testing/interpolation-sim';

const RUN_PX = RUN_SPEED * TICK_SEC; // 11 px/tick
const MOVER_PX = 31; // vật đi dọc 31 px/tick (620 px/s)
const G = EntityFlags.GROUNDED;
const STEP_MAX = 32; // D-01 (b)
const DRIFT_MAX = 33; // D-01 (d)
const STALL_TICK = 100; // snapshot đầu tiên bị server khựng giữ lại

const runner = (eid: number): SimEntity => ({
  eid,
  pose: (k) => ({ x: 100 + RUN_PX * k, y: 500, anim: AnimId.RUN, flags: G }),
});
const mover = (eid: number): SimEntity => ({
  eid,
  pose: (k) => ({ x: 600, y: MOVER_PX * k, anim: AnimId.FALL, flags: 0 }),
});

/** Mẫu D-49 luôn trong [75, 125] ms theo cấu trúc (bất biến I2 của D-54); sai số dấu phẩy động 1e-6 ms. */
function expectInBand(delays: readonly number[]): void {
  expect(delays.length).toBeGreaterThan(50);
  for (const d of delays) {
    expect(d).toBeGreaterThanOrEqual(75 - 1e-6);
    expect(d).toBeLessThanOrEqual(125 + 1e-6);
  }
}

/** Bước vẽ lớn nhất giữa hai frame liên tiếp của `eid`, bỏ frame gián đoạn do server. */
function maxStep(frames: readonly SimFrame[], eid: number): number {
  let max = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1]?.renders.get(eid);
    const b = frames[i]?.renders.get(eid);
    if (a !== undefined && b !== undefined && !b.discontinuity) max = Math.max(max, Math.hypot(b.x - a.x, b.y - a.y));
  }
  return max;
}

/** Lệch lớn nhất vị trí vẽ ↔ mẫu server mới nhất của `eid`, từ `fromMs`. */
function maxDrift(frames: readonly SimFrame[], eid: number, fromMs: number): number {
  let max = 0;
  for (const f of frames) {
    const r = f.renders.get(eid);
    if (f.now >= fromMs && r !== undefined) max = Math.max(max, Math.hypot(r.x - r.serverX, r.y - r.serverY));
  }
  return max;
}

/** Số snapshot lớn nhất tới giữa hai frame liên tiếp (cỡ đợt dồn), sau snapshot đầu tiên. */
function largestBurst(frames: readonly SimFrame[]): number {
  let max = 0;
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1]?.latestSnapshotTick ?? 0;
    if (prev > 0) max = Math.max(max, (frames[i]?.latestSnapshotTick ?? 0) - prev);
  }
  return max;
}

describe('InterpolationSystem + RenderClock — snapshot dồn và tới muộn (D-54)', () => {
  it('(9) cứ 8 tick một snapshot trễ 45 ms: mẫu D-49 trong [75, 125] dù công thức cũ có mẫu < 70', () => {
    const sim = runInterpolationSim({
      seed: 21,
      durationMs: 8_000,
      entities: [runner(1)],
      lateSnapshots: (k) => (k % 8 === 0 ? 45 : 0),
    });
    expectInBand(sim.arrivalDelaysMs);
    expect(Math.min(...sim.targetDelaysMs)).toBeLessThan(70);
    expect(maxStep(sim.frames, 1)).toBeLessThanOrEqual(STEP_MAX);
    expect(maxDrift(sim.frames, 1, SIM_CLIENT_START + 1_000)).toBeLessThanOrEqual(DRIFT_MAX);
    expect(sim.frames.some((f) => f.renders.get(1)?.mode === 'extrap')).toBe(false);
  });

  it('(10) server khựng làm k = 2–5 snapshot dồn: mẫu trong [75, 125], nhảy tới trần đúng k − 2 lần', () => {
    const cases = [
      { forMs: 60, burst: 2 },
      { forMs: 110, burst: 3 },
      { forMs: 160, burst: 4 },
      { forMs: 214, burst: 5 },
    ];
    for (const { forMs, burst } of cases) {
      const serverStall = { atMs: simSendAt(STALL_TICK) - 1, forMs };
      const sim = runInterpolationSim({ seed: 22, durationMs: 6_000, entities: [runner(1), mover(2)], serverStall });
      expect(largestBurst(sim.frames)).toBe(burst);
      expectInBand(sim.arrivalDelaysMs);
      expect(sim.renderJumps).toBe(burst - 2); // mỗi cú đúng 1 tick, từ snapshot thứ ba của đợt
      expect(sim.frames.some((f) => f.renders.get(1)?.mode === 'extrap')).toBe(false);
      // Giới hạn của D-54 (A-385): người chạy giữ (b) tới đợt 4, vật 31 px/tick tới đợt 3 (làm mượt cú nhảy > 30 px).
      if (burst <= 4) expect(maxStep(sim.frames, 1)).toBeLessThanOrEqual(STEP_MAX);
      if (burst <= 3) expect(maxStep(sim.frames, 2)).toBeLessThanOrEqual(STEP_MAX);
    }
  });

  it('(11) "run 18" (ba snapshot liền nhau trễ 30/42/43 ms): mẫu trong [75, 125], công thức cũ < 70', () => {
    const late = new Map([
      [STALL_TICK, 30],
      [STALL_TICK + 1, 42],
      [STALL_TICK + 2, 43],
    ]);
    const sim = runInterpolationSim({
      seed: 23,
      durationMs: 5_000,
      entities: [runner(1)],
      lateSnapshots: (k) => late.get(k) ?? 0,
    });
    expectInBand(sim.arrivalDelaysMs);
    expect(Math.min(...sim.targetDelaysMs)).toBeLessThan(70);
    expect(maxStep(sim.frames, 1)).toBeLessThanOrEqual(STEP_MAX);
    expect(maxDrift(sim.frames, 1, SIM_CLIENT_START + 1_000)).toBeLessThanOrEqual(DRIFT_MAX);
  });
});

const spawnAt = (x: number): EntitySpawn => ({
  eid: 1,
  kind: 'player',
  name: 'P1',
  race: 'HUMAN',
  level: 1,
  appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
  x,
  y: 500,
  anim: AnimId.RUN,
  flags: G,
});

describe('InterpolationSystem — làm mượt cú nhảy của đồng hồ vẽ (D-54, PROTOCOL.md mục 7.5)', () => {
  it('ngưỡng: dưới 1 tile (bước của D-01) và dưới ngưỡng đặt thẳng', () => {
    expect(CLOCK_JUMP_SMOOTH_PX).toBe(TILE_SIZE - 2);
    expect(CLOCK_JUMP_SMOOTH_PX).toBeLessThan(TILE_SIZE);
    expect(CLOCK_JUMP_SMOOTH_PX).toBeLessThan(INTERP_TELEPORT_PX);
  });

  it('(12) nhảy ≤ 30 px vẽ thẳng; > 30 px: bước 0 rồi trượt về đích; > 96 px: snap không gián đoạn', () => {
    const PX = 20; // px mỗi tick: mẫu tick k ở x = 20k
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnAt(PX)] });
    for (let k = 2; k <= 20; k++) store.applySnapshot(k, [[1, PX * k, 500, AnimId.RUN, G]]);
    const clock = new FakeRenderClock(5);
    const sys = new InterpolationSystem(clock);
    const frame = (now: number, rt: number, jumps: number) => {
      clock.rt = rt;
      clock.jumps = jumps;
      sys.update(now, store, 20);
      const r = sys.get(1);
      if (r === undefined) throw new Error('mất entity');
      return { x: r.x, mode: r.mode, discontinuity: r.discontinuity };
    };
    expect(frame(0, 5, 0)).toMatchObject({ discontinuity: true }); // spawn
    expect(frame(16, 5.3, 0).x).toBeCloseTo(106, 9);
    expect(frame(32, 6.7, 1).x).toBeCloseTo(134, 9); // nhảy 28 px: vẽ thẳng
    expect(frame(48, 8.5, 2)).toMatchObject({ mode: 'interp', discontinuity: false }); // nhảy 36 px
    expect(sys.get(1)?.x).toBeCloseTo(134, 9); // bước 0: giữ đúng chỗ vừa vẽ
    let prev = 134;
    for (let i = 1; i <= 7; i++) {
      const x = frame(48 + 16 * i, 8.5 + 0.3 * i, 2).x;
      expect(x - prev).toBeGreaterThan(0);
      expect(x - prev).toBeLessThanOrEqual(STEP_MAX);
      prev = x;
    }
    expect(prev).toBeCloseTo(PX * 10.6, 9); // sau RECONCILE_SMOOTH_MS: về đúng đích
    expect(frame(176, 15.7, 3)).toMatchObject({ mode: 'snap', discontinuity: false }); // nhảy 102 px: đặt thẳng
    expect(sys.get(1)?.x).toBeCloseTo(PX * 15.7, 9);
    const hitch = frame(192, 17.7, 3); // tick vẽ đổi 2 tick mà không có cú nhảy tới trần (frame giật): vẽ thẳng
    expect(hitch).toMatchObject({ mode: 'interp', discontinuity: false });
    expect(hitch.x).toBeCloseTo(PX * 17.7, 9);
  });
});
