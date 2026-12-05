import { TICK_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { DriftCorrectedScheduler, type SchedulerClock } from './drift-corrected-scheduler';

/** PRNG tất định (mulberry32) cho độ trễ ngẫu nhiên của timer giả. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface FakeTimer {
  id: number;
  at: number;
  fn: () => void;
}

/** Timer kiểu Windows: chỉ thức ở bội số `granularity` ms, cộng độ trễ ngẫu nhiên `lateness()`. */
class FakeSchedulerClock implements SchedulerClock {
  t = 0;
  cleared = 0;
  private timers: FakeTimer[] = [];
  private seq = 0;

  constructor(
    private readonly granularity = 0,
    private readonly lateness: () => number = () => 0,
  ) {}

  now(): number {
    return this.t;
  }

  setTimeout(fn: () => void, ms: number): unknown {
    const target = this.t + ms;
    const quantized = this.granularity > 0 ? Math.ceil(target / this.granularity) * this.granularity : target;
    this.seq += 1;
    this.timers.push({ id: this.seq, at: Math.max(this.t, quantized + this.lateness()), fn });
    return this.seq;
  }

  clearTimeout(handle: unknown): void {
    this.cleared += 1;
    this.timers = this.timers.filter((x) => x.id !== handle);
  }

  get pending(): number {
    return this.timers.length;
  }

  /** Chạy mọi timer tới hạn tới mốc `end` (theo thứ tự thời điểm), rồi đặt đồng hồ = end. */
  runUntil(end: number): void {
    for (;;) {
      const next = [...this.timers].sort((a, b) => a.at - b.at)[0];
      if (next === undefined || next.at > end) break;
      this.timers = this.timers.filter((x) => x !== next);
      this.t = Math.max(this.t, next.at);
      next.fn();
    }
    this.t = Math.max(this.t, end);
  }
}

interface Recorded {
  ticks: Array<{ tick: number; nowMs: number; slotAtMs: number }>;
  skips: Array<{ skipped: number; tick: number }>;
}

function setup(clock: FakeSchedulerClock): { s: DriftCorrectedScheduler; rec: Recorded } {
  const rec: Recorded = { ticks: [], skips: [] };
  const s = new DriftCorrectedScheduler(
    (tick, nowMs, slotAtMs) => rec.ticks.push({ tick, nowMs, slotAtMs }),
    (skipped, tick) => rec.skips.push({ skipped, tick }),
    clock,
  );
  return { s, rec };
}

describe('DriftCorrectedScheduler (ARCHITECTURE.md mục 8.3, R1-02)', () => {
  it('60 s với timer 15.6 ms + trễ ngẫu nhiên 0–8 ms → 1200 ± 20 tick, không bỏ tick', () => {
    const rnd = mulberry32(42);
    const clock = new FakeSchedulerClock(15.6, () => rnd() * 8);
    const { s, rec } = setup(clock);
    s.start();
    clock.runUntil(60_000);
    expect(Math.abs(rec.ticks.length - 1200)).toBeLessThanOrEqual(20);
    expect(rec.skips).toEqual([]);
    expect(s.tick).toBe(rec.ticks.length);
  });

  it('mốc lý thuyết của tick n là start + n × 50 ms (không trôi), tăng đều', () => {
    const rnd = mulberry32(7);
    const clock = new FakeSchedulerClock(15.6, () => rnd() * 8);
    const { s, rec } = setup(clock);
    s.start();
    clock.runUntil(10_000);
    rec.ticks.forEach((r, i) => {
      expect(r.tick).toBe(i + 1);
      expect(r.slotAtMs).toBeCloseTo(r.tick * TICK_MS, 6);
      expect(r.nowMs).toBeGreaterThanOrEqual(r.slotAtMs);
    });
  });

  it('chạy dồn tối đa 3 tick mỗi lần thức', () => {
    const clock = new FakeSchedulerClock();
    const { s, rec } = setup(clock);
    s.start();
    clock.t = 160; // event loop bận: timer đầu (hạn 50) thức muộn ở 160
    clock.runUntil(160);
    const perFire = new Map<number, number>();
    for (const r of rec.ticks) perFire.set(r.nowMs, (perFire.get(r.nowMs) ?? 0) + 1);
    for (const n of perFire.values()) expect(n).toBeLessThanOrEqual(3);
    expect(rec.ticks.map((r) => r.tick)).toEqual([1, 2, 3]);
    expect(rec.skips).toEqual([]);
  });

  it('treo 400 ms → onSkip(k) và tick bám đồng hồ (= thời gian / 50)', () => {
    const clock = new FakeSchedulerClock();
    const { s, rec } = setup(clock);
    s.start();
    clock.t = 400;
    clock.runUntil(400);
    expect(rec.ticks.slice(0, 3).map((r) => r.slotAtMs)).toEqual([50, 100, 150]);
    expect(rec.skips).toEqual([{ skipped: 4, tick: 7 }]);
    expect(s.tick).toBe(400 / TICK_MS);
    const last = rec.ticks.at(-1);
    expect(last).toEqual({ tick: 8, nowMs: 400, slotAtMs: 400 });
    clock.runUntil(1000);
    expect(s.tick).toBe(1000 / TICK_MS);
    const slots = rec.ticks.map((r) => r.slotAtMs);
    for (let i = 1; i < slots.length; i++) expect(slots[i]).toBeGreaterThan(slots[i - 1] ?? 0);
  });

  it('stop() dừng hẳn, gọi lại không sao; start() lại chạy tiếp từ tick cũ', () => {
    const clock = new FakeSchedulerClock();
    const { s, rec } = setup(clock);
    s.start();
    clock.runUntil(200);
    expect(s.running).toBe(true);
    s.stop();
    s.stop();
    expect(s.running).toBe(false);
    expect(clock.pending).toBe(0);
    const count = rec.ticks.length;
    clock.runUntil(1000);
    expect(rec.ticks.length).toBe(count);
    s.start();
    clock.runUntil(1100);
    expect(rec.ticks.at(-1)?.tick).toBe(count + 2);
  });

  it('stop() gọi trong runTick: không hẹn timer mới', () => {
    const clock = new FakeSchedulerClock();
    let s: DriftCorrectedScheduler | null = null;
    let calls = 0;
    s = new DriftCorrectedScheduler(
      () => {
        calls += 1;
        s?.stop();
      },
      () => undefined,
      clock,
    );
    s.start();
    clock.runUntil(1000);
    expect(calls).toBe(1);
    expect(clock.pending).toBe(0);
  });
});
