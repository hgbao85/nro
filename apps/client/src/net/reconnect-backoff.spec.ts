// D-55, A-216, TC-P1-NET-08: lịch nối lại theo mốc tính từ lúc mất kết nối (t0), lệch ngẫu nhiên chỉ lên trên; hạn mở
// engine 3 s ở lần theo mốc, 10 s ở lần khác; hỏng nhanh → 1–1,5; 3–3,5; 5,5–6; 8–8,5 s; cắt 5 s → nối lại ≤ 6 s; lần
// thử treo → 1–1,5 s, hết hạn 4–4,5 s thì thử ngay, lần 3 lúc 7–7,5 s; ≤ 8 lần trong mọi cửa sổ 60 s qua 10 phút mất
// mạng; một hẹn duy nhất; RATE_LIMITED không tiêu mốc; reset bắt đầu đợt mới. Khoảng cách tối thiểu 1 s giữa các lần
// bắt đầu: reconnect-backoff-spacing.spec.ts.
import {
  RECONNECT_DELAY_MAX_MS,
  RECONNECT_GRACE_MS,
  RECONNECT_GRACE_SLOTS_MS,
  RECONNECT_OPEN_TIMEOUT_MS,
  RECONNECT_SLOT_JITTER_MS,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
import { backoffStep, ReconnectScheduler } from './reconnect-backoff';
import { maxInWindow, randoms } from './testing/backoff-sim';
import { ManualTimers } from './testing/manual-timers';

const RS = [0, 0.25, 0.5, 0.75, 0.999];

interface Run {
  /** Mốc bắt đầu của từng lần thử (ms, mất kết nối lúc 0). */
  readonly starts: number[];
  readonly openTimeouts: number[];
}

/**
 * Mất kết nối lúc 0 (lần hẹn đầu tiên). Mỗi lần thử hỏng ngay (`hang` = false: mất mạng, bị từ chối) hoặc treo tới hết
 * hạn mở engine của nó (`hang` = true) rồi hẹn lần kế; lần bắt đầu lúc ≥ `upAt` thì nối được, không hẹn thêm.
 */
function simulate(random: () => number, opts: { hang: boolean; upAt?: number; untilMs: number }): Run {
  const timers = new ManualTimers();
  const now = (): number => timers.now;
  const starts: number[] = [];
  const openTimeouts: number[] = [];
  const scheduler: ReconnectScheduler = new ReconnectScheduler(timers, random, now, (openTimeoutMs) => {
    starts.push(timers.now);
    openTimeouts.push(openTimeoutMs);
    if (timers.now >= (opts.upAt ?? Number.POSITIVE_INFINITY)) return;
    if (opts.hang) timers.setTimeout(() => scheduler.scheduleBackoff(), openTimeoutMs);
    else scheduler.scheduleBackoff();
  });
  scheduler.scheduleBackoff();
  timers.advance(opts.untilMs);
  return { starts, openTimeouts };
}

describe('backoffStep', () => {
  it.each(RECONNECT_GRACE_SLOTS_MS.map((slot, n) => [n, slot]))(
    'lần %i theo mốc: t0 + %i ms + r × 500, số nguyên, hạn mở 3 s',
    (n, slot) => {
      for (const r of RS) {
        const step = backoffStep(n, 0, 0, () => r);
        expect(step.delayMs).toBeGreaterThanOrEqual(slot);
        expect(step.delayMs).toBeLessThanOrEqual(slot + RECONNECT_SLOT_JITTER_MS);
        expect(Number.isInteger(step.delayMs)).toBe(true);
        expect(step.openTimeoutMs).toBe(RECONNECT_OPEN_TIMEOUT_MS);
      }
      expect(backoffStep(n, 0, 0, () => 0).delayMs).toBe(slot);
    },
  );

  it('mốc tính từ t0, không từ lần hỏng: chờ phần còn lại; mốc đã qua thì thử ngay', () => {
    expect(backoffStep(1, 40_000, 42_000, () => 0)).toEqual({ delayMs: 1_000, openTimeoutMs: 3_000 });
    expect(backoffStep(1, 40_000, 44_200, () => 0.999)).toEqual({ delayMs: 0, openTimeoutMs: 3_000 });
    expect(backoffStep(3, 40_000, 40_000.4, () => 0)).toEqual({ delayMs: 8_000, openTimeoutMs: 3_000 });
  });

  it.each([4, 5, 20, 1_000])('lần %i (sau các mốc): 12–15 s sau lần hỏng, hạn mở 10 s, không phụ thuộc t0', (n) => {
    for (const r of RS) {
      const step = backoffStep(n, 0, 90_000, () => r);
      expect(step.delayMs).toBeGreaterThanOrEqual(RECONNECT_DELAY_MAX_MS);
      expect(step.delayMs).toBeLessThanOrEqual(15_000);
      expect(Number.isInteger(step.delayMs)).toBe(true);
      expect(step.openTimeoutMs).toBe(SOCKET_CONNECT_TIMEOUT_MS);
    }
    expect(backoffStep(n, 0, 90_000, () => 0).delayMs).toBe(12_000);
    expect(backoffStep(n, 0, 90_000, () => 0.999).delayMs).toBe(14_997);
  });
});

describe('ReconnectScheduler — lịch khi mất kết nối', () => {
  it.each([0, 0.5, 0.999])('random %s, hỏng ngay: 4 mốc rồi cách nhau 12–15 s; hạn mở 3 s ở mốc, 10 s sau đó', (r) => {
    const { starts, openTimeouts } = simulate(() => r, { hang: false, untilMs: 120_000 });
    RECONNECT_GRACE_SLOTS_MS.forEach((slot, n) => {
      expect(starts[n]).toBeGreaterThanOrEqual(slot);
      expect(starts[n]).toBeLessThanOrEqual(slot + RECONNECT_SLOT_JITTER_MS);
    });
    expect(starts.filter((t) => t < RECONNECT_GRACE_MS)).toHaveLength(RECONNECT_GRACE_SLOTS_MS.length);
    const after = starts.slice(RECONNECT_GRACE_SLOTS_MS.length - 1);
    for (let i = 1; i < after.length; i += 1) {
      const gap = (after[i] ?? Number.NaN) - (after[i - 1] ?? Number.NaN);
      expect(gap).toBeGreaterThanOrEqual(RECONNECT_DELAY_MAX_MS);
      expect(gap).toBeLessThanOrEqual(15_000);
    }
    expect(openTimeouts.slice(0, 4)).toEqual([3_000, 3_000, 3_000, 3_000]);
    expect(new Set(openTimeouts.slice(4))).toEqual(new Set([SOCKET_CONNECT_TIMEOUT_MS]));
  });

  it('cắt 5 s, mỗi lần thử hỏng ngay: lần nối được bắt đầu trong [5 s, 6 s] (r = 0 → 5,5 s; r → 1 → 6 s)', () => {
    for (const random of randoms()) {
      const { starts } = simulate(random, { hang: false, upAt: 5_000, untilMs: 30_000 });
      const ok = starts.at(-1) ?? Number.NaN;
      expect(ok).toBeGreaterThanOrEqual(5_000);
      expect(ok).toBeLessThanOrEqual(6_000);
    }
    expect(simulate(() => 0, { hang: false, upAt: 5_000, untilMs: 30_000 }).starts).toEqual([1_000, 3_000, 5_500]);
    expect(simulate(() => 0.999, { hang: false, upAt: 5_000, untilMs: 30_000 }).starts).toEqual([1_500, 3_500, 6_000]);
  });

  it('lần thử treo tới hết hạn mở 3 s: 1–1,5 s, hết hạn 4–4,5 s thì thử ngay, lần 3 lúc 7–7,5 s (≥ 2 lần trước 10 s)', () => {
    for (const random of randoms()) {
      const { starts } = simulate(random, { hang: true, untilMs: 30_000 });
      const [first = Number.NaN, second, third] = starts;
      expect(first).toBeGreaterThanOrEqual(1_000);
      expect(first).toBeLessThanOrEqual(1_500);
      expect(second).toBe(first + RECONNECT_OPEN_TIMEOUT_MS);
      expect(third).toBe(first + 2 * RECONNECT_OPEN_TIMEOUT_MS);
      expect(starts.filter((t) => t < RECONNECT_GRACE_MS).length).toBeGreaterThanOrEqual(2);
    }
    const r0 = simulate(() => 0, { hang: true, untilMs: 60_000 });
    expect(r0.starts).toEqual([1_000, 4_000, 7_000, 10_000, 25_000, 47_000]);
    expect(r0.openTimeouts).toEqual([3_000, 3_000, 3_000, 3_000, 10_000, 10_000]);
  });

  it('cắt 5 s, lần thử treo không tự hồi: lần thử bắt đầu sau khi có mạng vẫn trước khi hết grace (≤ 7,5 s)', () => {
    for (const random of randoms()) {
      const { starts } = simulate(random, { hang: true, upAt: 5_000, untilMs: 30_000 });
      expect(starts.at(-1)).toBeLessThanOrEqual(7_500);
      expect(starts.at(-1)).toBeLessThan(RECONNECT_GRACE_MS);
    }
  });

  it('mất mạng 10 phút: mọi cửa sổ 60 s có ≤ 8 lần bắt đầu (hỏng ngay hay treo), ≤ 5 khi đã qua các mốc', () => {
    for (const hang of [false, true]) {
      for (const random of randoms()) {
        const { starts } = simulate(random, { hang, untilMs: 600_000 });
        expect(maxInWindow(starts, 60_000)).toBeLessThanOrEqual(8);
        expect(maxInWindow(starts.slice(RECONNECT_GRACE_SLOTS_MS.length), 60_000)).toBeLessThanOrEqual(5);
        expect(starts.length).toBeGreaterThanOrEqual(hang ? 20 : 40); // lịch chạy suốt 10 phút
      }
    }
  });
});

describe('ReconnectScheduler — hẹn, RATE_LIMITED, reset', () => {
  it('chỉ một hẹn: hẹn mới thay hẹn cũ và trả lại mốc của hẹn cũ chưa chạy', () => {
    const timers = new ManualTimers();
    let runs = 0;
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => timers.now,
      () => (runs += 1),
    );
    expect(scheduler.scheduleBackoff()).toEqual({ delayMs: 1_000, openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS });
    timers.advance(400);
    // Hai sự kiện lỗi cho cùng một lần hỏng không làm mất mốc: hẹn cũ chưa chạy được trả lại rồi hẹn lại đúng mốc 0.
    expect(scheduler.scheduleBackoff()).toEqual({ delayMs: 600, openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS });
    expect(timers.pending).toBe(1);
    expect(scheduler.attempt).toBe(1);
    timers.advance(5_000);
    expect(runs).toBe(1);
    expect(scheduler.scheduled).toBe(false);
    scheduler.scheduleBackoff();
    scheduler.cancel();
    expect(scheduler.attempt).toBe(1);
    expect(scheduler.scheduleBackoff()).toEqual({ delayMs: 0, openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS });
    expect(scheduler.attempt).toBe(2);
  });

  it('scheduleAfter (RATE_LIMITED) không tăng bộ đếm, không tiêu mốc, hạn mở 10 s; cancel huỷ hẹn', () => {
    const timers = new ManualTimers();
    const runs: { at: number; openTimeoutMs: number }[] = [];
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => timers.now,
      (openTimeoutMs) => runs.push({ at: timers.now, openTimeoutMs }),
    );
    scheduler.scheduleBackoff(); // t0 = 0, lần 0 lúc 1 s
    timers.advance(1_000);
    scheduler.scheduleAfter(500); // RATE_LIMITED ở lần 0
    expect(scheduler.attempt).toBe(1);
    timers.advance(499);
    expect(runs).toHaveLength(1);
    timers.advance(1);
    expect(runs[1]).toEqual({ at: 1_500, openTimeoutMs: SOCKET_CONNECT_TIMEOUT_MS });
    scheduler.scheduleBackoff(); // lần 1: vẫn mốc 3 s tính từ t0 (cách lần RATE_LIMITED 1,5 s ≥ 1 s)
    timers.advance(10_000);
    expect(runs[2]).toEqual({ at: 3_000, openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS });
    expect(scheduler.attempt).toBe(2);
    scheduler.scheduleAfter(100);
    scheduler.cancel();
    timers.advance(1_000);
    expect(runs).toHaveLength(3);
  });

  it('reset: huỷ hẹn, đếm lại từ 0 và lấy mốc t0 mới (mốc cũ đã qua không làm lần kế chạy ngay)', () => {
    const timers = new ManualTimers();
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => timers.now,
      () => undefined,
    );
    scheduler.scheduleBackoff();
    scheduler.scheduleBackoff();
    scheduler.scheduleBackoff();
    timers.advance(20_000);
    scheduler.scheduleBackoff();
    scheduler.reset();
    expect(scheduler.attempt).toBe(0);
    expect(scheduler.scheduled).toBe(false);
    expect(timers.pending).toBe(0);
    expect(scheduler.scheduleBackoff()).toEqual({ delayMs: 1_000, openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS });
  });
});
