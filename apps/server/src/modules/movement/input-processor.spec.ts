import {
  Buttons,
  CollisionGrid,
  createPlayerState,
  INPUT_MAX_PER_SEC,
  type PlayerPhysicsState,
  RUN_SPEED,
  TICK_MS,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { InputProcessor, inputProcessorOptions } from './input-processor';
import type { InputState } from './input-state';

const proc = new InputProcessor(inputProcessorOptions(INPUT_MAX_PER_SEC));
/** Sàn phẳng 300 tile (9600 px), mặt sàn ở y = 96. */
const FLAT = CollisionGrid.fromAscii(['.'.repeat(300), '.'.repeat(300), '.'.repeat(300), '#'.repeat(300)]);
const FLOOR_Y = 96;
const standing = (x = 100): PlayerPhysicsState => createPlayerState(x, FLOOR_Y, 'right', FLAT);

function fill(s: InputState, from: number, count: number, buttons: number = Buttons.RIGHT): void {
  for (let i = 0; i < count; i += 1) expect(proc.accept(s, from + i, buttons).code).toBeNull();
}

describe('InputProcessor: tuỳ chọn và trạng thái đầu', () => {
  it('lấy hằng D-35 của @dw/shared, chỉ tốc độ nạp từ env', () => {
    expect(inputProcessorOptions(45)).toEqual({
      inputMaxPerSec: 45,
      bucketCapacity: 60,
      queueMax: 20,
      maxInputsPerTick: 3,
      budgetMax: 25,
      budgetStart: 5,
      stallMaxTicks: 10,
      overBudgetGraceMs: 2_000,
      overBudgetGapMs: 1_000,
      violationMinIntervalMs: 1_000,
    });
  });

  it('createState = trạng thái sau khi gắn socket', () => {
    const s = proc.createState(1234);
    expect(s).toEqual({
      bucket: { tokens: 60, updatedAt: 1234 },
      queue: [],
      lastAcceptedSeq: 0,
      lastProcessedSeq: 0,
      budget: 5,
      stallTicks: 0,
      overBudgetSince: null,
      lastOverBudgetAt: 0,
      lastBudgetViolationAt: 0,
    });
  });

  it('lớp 1: bucket 60, nạp 30/s; retryAfterMs khi rỗng', () => {
    const s = proc.createState(0);
    let ok = 0;
    while (proc.takeToken(s, 0)) ok += 1;
    expect(ok).toBe(60);
    expect(proc.retryAfterMs(s)).toBe(34);
    expect(proc.takeToken(s, 1_000)).toBe(true);
    expect(s.bucket.tokens).toBeCloseTo(29, 6);
  });
});

describe('InputProcessor.accept (PROTOCOL.md mục 7.1)', () => {
  it('seq cũ hoặc trùng → SEQ_INVALID, không đổi lastAcceptedSeq; seq nhảy xa được nhận', () => {
    const s = proc.createState(0);
    expect(proc.accept(s, 5, 0)).toEqual({ code: null, droppedOldest: false, active: false });
    expect(proc.accept(s, 5, 2)).toEqual({ code: 'SEQ_INVALID', droppedOldest: false, active: false });
    expect(proc.accept(s, 3, 2).code).toBe('SEQ_INVALID');
    expect(s.lastAcceptedSeq).toBe(5);
    expect(s.queue).toEqual([[5, 0]]);
    expect(proc.accept(s, 6, 0).code).toBeNull();
    expect(proc.accept(s, 4_000_000_000, 0).code).toBeNull();
    expect(s.lastAcceptedSeq).toBe(4_000_000_000);
  });

  it('mask nút GĐ1 = 15; active khi còn nút sau mask', () => {
    const s = proc.createState(0);
    expect(proc.accept(s, 1, 127).active).toBe(true);
    expect(proc.accept(s, 2, 16 | 32 | 64).active).toBe(false);
    expect(proc.accept(s, 3, Buttons.WALK).active).toBe(true);
    expect(s.queue).toEqual([
      [1, 15],
      [2, 0],
      [3, 8],
    ]);
  });

  it('hàng đợi tối đa 20: tràn thì bỏ cũ nhất và ack nó (lastProcessedSeq)', () => {
    const s = proc.createState(0);
    fill(s, 1, 20);
    expect(s.lastProcessedSeq).toBe(0);
    const r = proc.accept(s, 21, Buttons.RIGHT);
    expect(r).toEqual({ code: null, droppedOldest: true, active: true });
    expect(s.queue).toHaveLength(20);
    expect(s.queue[0]).toEqual([2, Buttons.RIGHT]);
    expect(s.lastProcessedSeq).toBe(1);
  });
});

describe('InputProcessor.processTick (lớp 2, D-35)', () => {
  it('mỗi input là đúng 1 bước 50 ms, ≈ 11 px ở tốc độ chạy', () => {
    const s = proc.createState(0);
    fill(s, 1, 1);
    const r = proc.processTick(s, standing(), FLAT, 50);
    expect(r).toMatchObject({ steps: 1, consumed: 1, violation: null });
    expect(r.phys.x).toBe(100 + RUN_SPEED * 0.05);
    expect(s.lastProcessedSeq).toBe(1);
  });

  it('tối đa 3 input/tick, kể cả input bị bỏ vì vượt ngân sách', () => {
    const s = proc.createState(0);
    fill(s, 1, 10);
    s.budget = 0;
    const r = proc.processTick(s, standing(), FLAT, 50);
    expect(r.consumed).toBe(3);
    expect(r.steps).toBe(1); // ngân sách +1 → đúng một bước, hai input còn lại bị bỏ
    expect(s.lastProcessedSeq).toBe(3);
    expect(s.queue).toHaveLength(7);
    expect(s.overBudgetSince).toBe(50);
  });

  it('ngân sách bắt đầu 5, +1 mỗi tick, trần 25', () => {
    const s = proc.createState(0);
    expect(s.budget).toBe(5);
    proc.processTick(s, standing(), FLAT, 50);
    expect(s.budget).toBe(6);
    s.budget = 25;
    proc.processTick(s, standing(), FLAT, 100);
    expect(s.budget).toBe(25);
  });

  it('đứng chờ ≤ 10 tick không step; từ tick thứ 11 bước trung tính tốn 1 ngân sách', () => {
    const s = proc.createState(0);
    let phys = { ...standing(), y: 40, grounded: false }; // lơ lửng: chỉ bước thật mới rơi
    for (let t = 1; t <= 10; t += 1) {
      const r = proc.processTick(s, phys, FLAT, t * TICK_MS);
      expect(r.steps).toBe(0);
      expect(r.phys).toBe(phys);
      phys = r.phys;
    }
    expect(s.budget).toBe(15);
    const r11 = proc.processTick(s, phys, FLAT, 11 * TICK_MS);
    expect(r11.steps).toBe(1);
    expect(r11.phys.y).toBeGreaterThan(40);
    expect(s.budget).toBe(15);
    fill(s, 1, 1);
    proc.processTick(s, r11.phys, FLAT, 12 * TICK_MS);
    expect(s.stallTicks).toBe(0);
  });

  it('chuỗi vượt ngân sách: vi phạm đầu tiên sau > 2 s, sau đó ≤ 1 lần/1000 ms', () => {
    const s = proc.createState(0);
    let phys = standing();
    let seq = 1;
    let since: number | null = null;
    const violations: number[] = [];
    for (let tick = 1; tick <= 200; tick += 1) {
      const now = tick * TICK_MS;
      fill(s, seq, 2); // 40 input/s: nhanh gấp đôi đồng hồ server
      seq += 2;
      const r = proc.processTick(s, phys, FLAT, now);
      phys = r.phys;
      since ??= s.overBudgetSince;
      if (r.violation !== null) violations.push(now);
    }
    expect(since).not.toBeNull();
    const first = violations[0] ?? Number.NaN;
    expect(first - (since ?? 0)).toBeGreaterThan(2_000);
    expect(first - (since ?? 0)).toBeLessThanOrEqual(2_000 + TICK_MS);
    for (let i = 1; i < violations.length; i += 1) {
      expect((violations[i] ?? 0) - (violations[i - 1] ?? 0)).toBeGreaterThanOrEqual(1_000);
    }
    expect(violations.length).toBeGreaterThanOrEqual(6);
  });

  it('chuỗi đứt khi quá 1 s không có lần bỏ nào', () => {
    const s = proc.createState(0);
    s.budget = 0;
    fill(s, 1, 2);
    proc.processTick(s, standing(), FLAT, 1_000); // 1 bước, 1 bị bỏ
    expect(s.overBudgetSince).toBe(1_000);
    proc.processTick(s, standing(), FLAT, 2_000); // không bỏ, mới 1000 ms: chuỗi còn
    expect(s.overBudgetSince).toBe(1_000);
    proc.processTick(s, standing(), FLAT, 2_001); // > 1000 ms từ lần bỏ cuối: đứt
    expect(s.overBudgetSince).toBeNull();
    s.budget = -1;
    fill(s, 3, 1);
    const r = proc.processTick(s, standing(), FLAT, 3_500);
    expect(r.violation).toBeNull();
    expect(s.overBudgetSince).toBe(3_500);
  });

  it('stepUnbudgeted: input trung tính, không đụng hàng đợi hay ngân sách', () => {
    const s = proc.createState(0);
    fill(s, 1, 2);
    const moving = { ...standing(), vx: 220 };
    const next = proc.stepUnbudgeted(moving, FLAT);
    expect(next.vx).toBe(0);
    expect(s.queue).toHaveLength(2);
    expect(s.budget).toBe(5);
  });

  it('onSkip cộng k ngân sách, trần 25', () => {
    const s = proc.createState(0);
    proc.onSkip(s, 3);
    expect(s.budget).toBe(8);
    proc.onSkip(s, 100);
    expect(s.budget).toBe(25);
    proc.onSkip(s, 0);
    expect(s.budget).toBe(25);
  });
});

describe('InputProcessor: đặt lại trạng thái (PROTOCOL.md mục 7.2)', () => {
  function dirtyState(): InputState {
    const s = proc.createState(0);
    while (proc.takeToken(s, 0));
    fill(s, 1, 5);
    s.lastProcessedSeq = 3;
    s.budget = 0;
    s.stallTicks = 7;
    s.overBudgetSince = 10;
    s.lastOverBudgetAt = 20;
    s.lastBudgetViolationAt = 30;
    return s;
  }

  it('resetForSocket: seq về 0, bucket đầy, ngân sách 5', () => {
    const s = dirtyState();
    proc.resetForSocket(s, 9_000);
    expect(s).toEqual(proc.createState(9_000));
  });

  it('resetForLoading: bỏ hàng đợi, ngân sách 5; giữ bucket và seq', () => {
    const s = dirtyState();
    const tokens = s.bucket.tokens;
    proc.resetForLoading(s);
    expect(s.queue).toEqual([]);
    expect(s.budget).toBe(5);
    expect(s.stallTicks).toBe(0);
    expect(s.overBudgetSince).toBeNull();
    expect(s.bucket.tokens).toBe(tokens);
    expect(s.lastAcceptedSeq).toBe(5);
    expect(s.lastProcessedSeq).toBe(3);
    expect(proc.accept(s, 5, 0).code).toBe('SEQ_INVALID');
  });
});

describe('InputProcessor: chống speedhack trên sàn phẳng 300 tile', () => {
  it('flood 1000 input/s trong 10 s: quãng đường ≤ 220 × 10 × 1.05, số bước ≤ số tick + 5', () => {
    const s = proc.createState(0);
    let phys = standing();
    let seq = 1;
    let ticks = 0;
    let steps = 0;
    for (let t = 1; t <= 10_000; t += 1) {
      if (proc.takeToken(s, t)) proc.accept(s, seq, Buttons.RIGHT);
      seq += 1;
      if (t % TICK_MS === 0) {
        const r = proc.processTick(s, phys, FLAT, t);
        phys = r.phys;
        steps += r.steps;
        ticks += 1;
      }
    }
    expect(ticks).toBe(200);
    expect(steps).toBeLessThanOrEqual(ticks + 5);
    expect(phys.x - 100).toBeLessThanOrEqual(RUN_SPEED * 10 * 1.05);
  });

  it('20 input/s đều đặn trong 10 s: đi được ≥ 2090 px', () => {
    const s = proc.createState(0);
    let phys = standing();
    for (let tick = 1; tick <= 200; tick += 1) {
      const now = tick * TICK_MS;
      expect(proc.takeToken(s, now - 10)).toBe(true);
      expect(proc.accept(s, tick, Buttons.RIGHT).code).toBeNull();
      phys = proc.processTick(s, phys, FLAT, now).phys;
    }
    expect(phys.x - 100).toBeGreaterThanOrEqual(2_090);
    expect(s.lastProcessedSeq).toBe(200);
  });
});
