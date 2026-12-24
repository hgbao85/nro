// InterpolationSystem (P1-43, cổng của ROADMAP): mô phỏng tất định server 20 tick/s, trễ 3 ± 2 ms, client xử lý gói
// trễ 0–8 ms, ping/pong vào ClockSync thật (đồng hồ vẽ RenderClock, D-54), frame 16,67 ± 2 ms
// (systems/testing/interpolation-sim.ts). Tám trường hợp bắt buộc của cổng P1-43 (T4.1; (3), (5), (7) viết lại theo
// D-54: tick vẽ đã neo không vượt tick mới nhất − 0,5 nên không ngoại suy, đích không tin được bị bỏ qua) cộng các luật
// cờ/anim/pool đọc trực tiếp. Snapshot dồn, tới muộn và làm mượt cú nhảy của đồng hồ vẽ: interpolation-bursts.spec.ts.
import { AnimId, EntityFlags, MAX_FALL_SPEED, RUN_SPEED, TICK_MS, TICK_SEC, type EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { RemoteEntityStore } from '../entities/remote-entity-store';
import { InterpolationSystem } from './interpolation-system';
import { FakeRenderClock } from './testing/fake-render-clock';
import { runInterpolationSim, SIM_CLIENT_START, type SimEntity, type SimFrame } from './testing/interpolation-sim';

const RUN_PX = RUN_SPEED * TICK_SEC; // 11 px/tick
const FALL_PX = MAX_FALL_SPEED * TICK_SEC; // 45 px/tick
const G = EntityFlags.GROUNDED;
const STEP_MAX = 32; // D-01: không có bước > 1 tile giữa 2 frame
const DRIFT_MAX = 33; // D-01: 220 px/s × 150 ms
const EPS = 1e-9;

const runner = (eid: number, x0 = 100): SimEntity => ({
  eid,
  pose: (k) => ({ x: x0 + RUN_PX * k, y: 500, anim: AnimId.RUN, flags: G }),
});

interface Step {
  readonly i: number;
  readonly step: number;
}

/** Bước vẽ giữa mọi cặp frame liên tiếp của `eid`, bỏ frame gián đoạn do server (spawn, snap qua mẫu lệch). */
function stepsOf(frames: readonly SimFrame[], eid: number): Step[] {
  const out: Step[] = [];
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1]?.renders.get(eid);
    const b = frames[i]?.renders.get(eid);
    if (a === undefined || b === undefined || b.discontinuity) continue;
    out.push({ i, step: Math.hypot(b.x - a.x, b.y - a.y) });
  }
  return out;
}

const maxOf = (xs: readonly number[]): number => xs.reduce((m, v) => Math.max(m, v), 0);

describe('InterpolationSystem — mô phỏng tất định', () => {
  it('(1) chạy 220 px/s trong 10 s: độ trễ lúc áp dụng ∈ [70, 130] ms, bước ≤ 32 px, lệch ổn định ≤ 33 px', () => {
    const sim = runInterpolationSim({ seed: 11, durationMs: 10_000, entities: [runner(1)] });
    expect(sim.arrivalDelaysMs.length).toBeGreaterThan(190);
    for (const d of sim.arrivalDelaysMs) {
      expect(d).toBeGreaterThanOrEqual(70);
      expect(d).toBeLessThanOrEqual(130);
    }
    const steps = stepsOf(sim.frames, 1);
    expect(steps.length).toBeGreaterThan(550);
    expect(maxOf(steps.map((s) => s.step))).toBeLessThanOrEqual(STEP_MAX);
    const settled = sim.frames.filter((f) => f.now >= SIM_CLIENT_START + 1_000);
    for (const f of settled) {
      const r = f.renders.get(1);
      expect(r?.mode).toBe('interp');
      expect(Math.hypot((r?.x ?? 0) - (r?.serverX ?? 0), (r?.y ?? 0) - (r?.serverY ?? 0))).toBeLessThanOrEqual(
        DRIFT_MAX,
      );
    }
  });

  it('(2) rơi ở MAX_FALL_SPEED: bước ≤ 32 px', () => {
    const faller: SimEntity = { eid: 2, pose: (k) => ({ x: 400, y: FALL_PX * k, anim: AnimId.FALL, flags: 0 }) };
    const sim = runInterpolationSim({ seed: 12, durationMs: 5_000, entities: [faller] });
    const steps = stepsOf(sim.frames, 2).map((s) => s.step);
    expect(maxOf(steps)).toBeGreaterThan(10); // đang rơi thật
    expect(maxOf(steps)).toBeLessThanOrEqual(STEP_MAX);
  });

  it('(3) TCP nghẽn 500 ms: đồng hồ vẽ hãm rồi đứng ở L − 0,5 chậm nhất 35 ms sau hạn, không ngoại suy', () => {
    const stall = { atMs: SIM_CLIENT_START + 3_000, forMs: 500 };
    const sim = runInterpolationSim({ seed: 13, durationMs: 6_000, entities: [runner(3)], stall });
    const during = sim.frames.filter((f) => f.now >= stall.atMs && f.now < stall.atMs + stall.forMs);
    const first = during[0];
    if (first === undefined) throw new Error('không có frame trong quãng nghẽn');
    const lastTick = first.latestSnapshotTick;
    expect(during.every((f) => f.latestSnapshotTick === lastTick)).toBe(true);
    // Hạn của snapshot lastTick + 1 = lúc đích bằng lastTick − 1; quãng nghẽn không có sự kiện nên đích tuyến tính.
    const due = first.now + (lastTick - 1 - first.targetTick) * TICK_MS;
    const holding = during.filter((f) => f.now >= due + 36);
    expect(holding.length).toBeGreaterThan(10);
    for (const f of holding) expect(f.renderTick).toBeCloseTo(lastTick - 0.5, 9);
    for (const f of during) expect(f.renderTick).toBeLessThanOrEqual(lastTick - 0.5 + EPS);
    const held = during.at(-1)?.renders.get(3); // đứng giữa hai mẫu cuối, vẫn là nội suy
    expect(held?.mode).toBe('interp');
    expect(held?.x).toBeCloseTo(100 + RUN_PX * (lastTick - 0.5), 6);
    expect(sim.frames.some((f) => f.renders.get(3)?.mode === 'extrap')).toBe(false);
  });

  it('(4) dịch chuyển 200 px: đúng một frame `snap` có gián đoạn, không nội suy qua chỗ nhảy', () => {
    const T = 100;
    const xAt = (k: number): number => 100 + RUN_PX * k + (k >= T ? 200 : 0);
    const jumper: SimEntity = { eid: 4, pose: (k) => ({ x: xAt(k), y: 500, anim: AnimId.RUN, flags: G }) };
    const sim = runInterpolationSim({ seed: 14, durationMs: 6_000, entities: [jumper] });
    expect(sim.spawnTick).toBeLessThan(T - 20);
    const snaps = sim.frames.filter((f) => f.renders.get(4)?.mode === 'snap');
    expect(snaps).toHaveLength(1);
    expect(snaps[0]?.renders.get(4)?.discontinuity).toBe(true);
    const discs = sim.frames.filter((f) => f.renders.get(4)?.discontinuity === true);
    expect(discs).toHaveLength(2); // frame đầu sau spawn + frame snap
    for (const f of sim.frames) {
      const x = f.renders.get(4)?.x ?? 0;
      expect(x <= xAt(T - 1) || x >= xAt(T)).toBe(true);
    }
    expect(maxOf(stepsOf(sim.frames, 4).map((s) => s.step))).toBeLessThanOrEqual(STEP_MAX);
  });

  it('(5) entity đứng yên vắng trong snapshot: không ngoại suy; tick vẽ không vượt L − 0,5 kể cả khi nghẽn', () => {
    const rest: SimEntity = { eid: 5, deltaOnly: true, pose: () => ({ x: 300, y: 500, anim: AnimId.IDLE, flags: G }) };
    const stall = { atMs: SIM_CLIENT_START + 2_000, forMs: 600 };
    const sim = runInterpolationSim({ seed: 15, durationMs: 5_000, entities: [rest, runner(6)], stall });
    for (const f of sim.frames) {
      const r = f.renders.get(5);
      expect(r?.mode).not.toBe('extrap');
      expect([r?.x, r?.y]).toEqual([300, 500]);
    }
    const anchored = sim.frames.filter((f) => f.latestSnapshotTick > 0); // sau snapshot đầu tiên: đồng hồ vẽ đã neo
    expect(anchored.length).toBeGreaterThan(250);
    for (const f of anchored) expect(f.renderTick).toBeLessThanOrEqual(f.latestSnapshotTick - 0.5 + EPS);
    const stalled = anchored.filter((f) => f.now >= stall.atMs && f.now < stall.atMs + stall.forMs);
    expect(stalled.every((f) => f.renders.get(6)?.mode === 'interp')).toBe(true); // người chạy đứng chờ giữa 2 mẫu
    expect(sim.frames.some((f) => f.renders.get(6)?.mode === 'extrap')).toBe(false);
  });

  it('(6) có lại sau quãng vắng: chuyển động bắt đầu đúng tick nhờ mẫu ngầm (A-305)', () => {
    const M = 100;
    const xAt = (k: number): number => (k < M ? 300 : 300 + RUN_PX * (k - M + 1));
    const starter: SimEntity = {
      eid: 7,
      deltaOnly: true,
      pose: (k) => ({ x: xAt(k), y: 500, anim: k < M ? AnimId.IDLE : AnimId.RUN, flags: G }),
    };
    const sim = runInterpolationSim({ seed: 16, durationMs: 6_000, entities: [starter] });
    const firstMove = sim.frames.findIndex((f) => (f.renders.get(7)?.x ?? 300) > 300);
    expect(firstMove).toBeGreaterThan(0);
    expect(sim.frames[firstMove]?.renderTick).toBeGreaterThanOrEqual(M - 1);
    for (const f of sim.frames.slice(0, firstMove)) expect(f.renders.get(7)?.x).toBe(300);
    expect(maxOf(stepsOf(sim.frames, 7).map((s) => s.step))).toBeLessThanOrEqual(STEP_MAX);
  });

  it('(7) pong lệch −8 tick: đích không tin được bị bỏ qua — đồng hồ vẽ không nhảy, không snap, bước ≤ 32 px', () => {
    const skewAt = SIM_CLIENT_START + 4_000;
    const sim = runInterpolationSim({
      seed: 17,
      durationMs: 8_000,
      entities: [runner(8)],
      skewedPong: { atMs: skewAt, tickShift: -8 },
    });
    const skewed = sim.frames.filter((f) => f.now > skewAt && f.targetTick < f.latestSnapshotTick - 4);
    expect(skewed.length).toBeGreaterThan(10); // mẫu lệch đang định nghĩa đích (tới pong kế tiếp)
    for (const f of sim.frames) {
      expect(Number.isFinite(f.renderTick)).toBe(true);
      expect(Number.isFinite(f.renders.get(8)?.x) && Number.isFinite(f.renders.get(8)?.y)).toBe(true);
      if (f.latestSnapshotTick === 0) continue;
      expect(f.renderTick).toBeGreaterThanOrEqual(f.latestSnapshotTick - 2.5 - EPS);
      expect(f.renderTick).toBeLessThanOrEqual(f.latestSnapshotTick - 0.5 + EPS);
    }
    expect(sim.renderJumps).toBe(0);
    for (const d of sim.arrivalDelaysMs) {
      expect(d).toBeGreaterThanOrEqual(75 - 1e-6);
      expect(d).toBeLessThanOrEqual(125 + 1e-6);
    }
    expect(maxOf(stepsOf(sim.frames, 8).map((s) => s.step))).toBeLessThanOrEqual(STEP_MAX);
    expect(sim.frames.some((f) => f.renders.get(8)?.mode === 'snap')).toBe(false);
  });

  it('(8) không cấp phát: cùng một object RemoteRender cho mỗi entity suốt 1 000 frame', () => {
    const sim = runInterpolationSim({ seed: 18, durationMs: 17_500, entities: [runner(9), runner(10, 900)] });
    expect(sim.frames.length).toBeGreaterThanOrEqual(1_000);
    for (const eid of [9, 10]) {
      const first = sim.frames[0]?.renders.get(eid)?.ref;
      expect(first).toBeDefined();
      for (const f of sim.frames) expect(f.renders.get(eid)?.ref).toBe(first);
    }
  });
});

const spawnOf = (eid: number, x: number, flags: number): EntitySpawn => ({
  eid,
  kind: 'player',
  name: `P${eid}`,
  race: 'HUMAN',
  level: 1,
  appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
  x,
  y: 500,
  anim: AnimId.IDLE,
  flags,
});

describe('InterpolationSystem — luật trực tiếp', () => {
  it('cờ: FACING_LEFT, LINKDEAD; anim lạ → IDLE; serverX/Y/flags là mẫu mới nhất; gián đoạn chỉ ở frame đầu', () => {
    const store = new RemoteEntityStore();
    const clock = new FakeRenderClock(1);
    const sys = new InterpolationSystem(clock);
    store.spawn({ tick: 1, entities: [spawnOf(1, 100, EntityFlags.FACING_LEFT | EntityFlags.LINKDEAD | G)] });
    store.applySnapshot(2, [[1, 111, 500, 99, G]]);
    sys.update(0, store, store.latestSnapshotTick);
    expect(sys.renderTick).toBe(1);
    expect(sys.get(1)).toMatchObject({ x: 100, anim: AnimId.IDLE, facingLeft: true, linkdead: true, mode: 'interp' });
    expect(sys.get(1)).toMatchObject({ serverX: 111, serverY: 500, serverFlags: G, discontinuity: true });
    store.applySnapshot(3, [[1, 122, 500, AnimId.RUN, G]]);
    clock.rt = 2;
    sys.update(16, store, store.latestSnapshotTick);
    expect(sys.get(1)).toMatchObject({ x: 111, anim: AnimId.IDLE, facingLeft: false, linkdead: false });
    expect(sys.get(1)?.discontinuity).toBe(false);
  });

  it('snap do client (frame giật khi rơi 45 px/tick) không là gián đoạn; snap qua hai mẫu server lệch > 96 px thì là (A-304)', () => {
    const clock = new FakeRenderClock(1);
    const sys = new InterpolationSystem(clock);
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnOf(1, 100, 0)] });
    for (let k = 2; k <= 8; k++) store.applySnapshot(k, [[1, 100, 500 + FALL_PX * (k - 1), AnimId.IDLE, 0]]);
    sys.update(0, store, 8);
    expect(sys.get(1)?.discontinuity).toBe(true); // spawn
    clock.rt = 1.2;
    sys.update(10, store, 8);
    expect(sys.get(1)).toMatchObject({ mode: 'interp', discontinuity: false });
    clock.rt = 3.4; // frame 110 ms: đích đi 99 px giữa hai frame, mọi cặp mẫu server chỉ lệch 45 px
    sys.update(120, store, 8);
    expect(sys.get(1)).toMatchObject({ mode: 'snap', discontinuity: false, y: 500 + FALL_PX * 2.4 });
    clock.rt = 7.9; // tick vẽ đổi 4,5 tick (không phải cú nhảy tới trần): vẫn do client
    sys.update(136, store, 8);
    expect(sys.get(1)).toMatchObject({ mode: 'snap', discontinuity: false });
    store.applySnapshot(9, [[1, 400, 500 + FALL_PX * 7, AnimId.IDLE, 0]]); // server đặt thẳng 300 px
    clock.rt = 8;
    sys.update(152, store, 9);
    expect(sys.get(1)).toMatchObject({ x: 100, mode: 'hold', discontinuity: false });
    clock.rt = 9;
    sys.update(168, store, 9);
    expect(sys.get(1)).toMatchObject({ x: 400, mode: 'snap', discontinuity: true });
  });

  it('frame trễ ~1 s: cặp mẫu đặt thẳng đã bị đẩy khỏi vòng 20 mẫu vẫn tính là gián đoạn do server (A-305)', () => {
    const clock = new FakeRenderClock(13.2);
    const sys = new InterpolationSystem(clock);
    const store = new RemoteEntityStore();
    store.spawn({ tick: 5, entities: [spawnOf(1, 100, G)] });
    for (let k = 6; k <= 15; k++) store.applySnapshot(k, []);
    sys.update(0, store, 15);
    expect(sys.get(1)).toMatchObject({ x: 100, discontinuity: true }); // spawn
    sys.update(16, store, 15);
    expect(sys.get(1)).toMatchObject({ x: 100, mode: 'hold', discontinuity: false });
    // Server đặt thẳng 800 px ở tick 16 (ví dụ LINKDEAD đặt lại chỗ); mỗi tick một mẫu (cờ đổi) nên tới tick 45 vòng
    // chỉ còn mẫu 26..45, cặp 15→16 đã mất.
    for (let k = 16; k <= 45; k++) store.applySnapshot(k, [[1, 900, 500, AnimId.IDLE, k % 2 === 0 ? G : 0]]);
    clock.rt = 43;
    sys.update(1_016, store, 45);
    expect(sys.get(1)).toMatchObject({ x: 900, mode: 'snap', discontinuity: true });
  });

  it('forget/reset trả slot về pool; eid mới dùng lại đúng object cũ; eid không còn trong kho tự bị gỡ', () => {
    const store = new RemoteEntityStore();
    const sys = new InterpolationSystem(new FakeRenderClock(0));
    store.spawn({ tick: 1, entities: [spawnOf(1, 100, G), spawnOf(2, 200, G)] });
    sys.update(0, store, 1);
    const a = sys.get(1);
    sys.forget(1);
    store.despawn([1]);
    store.spawn({ tick: 2, entities: [spawnOf(3, 300, G)] });
    sys.update(16, store, 2);
    expect(sys.get(3)).toBe(a);
    expect(sys.get(3)).toMatchObject({ eid: 3, x: 300, discontinuity: true });
    store.despawn([2]);
    sys.update(32, store, 2);
    expect(sys.get(2)).toBeUndefined();
    sys.reset();
    expect(sys.size).toBe(0);
  });
});
