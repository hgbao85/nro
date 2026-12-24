// D-55 (PROTOCOL.md mục 1.4, A-386): lần theo mốc bắt đầu ≥ SLOT_MIN_SPACING_MS (1 s) sau lần bắt đầu thử gần nhất,
// tính mọi đường (theo mốc, RATE_LIMITED, connect/pageshow qua `noteStart`). Sau một lần thử bắt đầu muộn các mốc đã
// qua không chạy dồn trong cùng một ms; mọi chuỗi lần theo mốc hỏng ngay hay treo tới hết hạn 3 s vẫn trong cửa sổ của
// mốc.
import { RECONNECT_DELAY_MAX_MS, RECONNECT_GRACE_SLOTS_MS, RECONNECT_SLOT_JITTER_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { backoffStep, ReconnectScheduler, SLOT_MIN_SPACING_MS } from './reconnect-backoff';
import { maxInWindow, minGap, randoms } from './testing/backoff-sim';
import { ManualTimers } from './testing/manual-timers';

interface FailFastRig {
  readonly timers: ManualTimers;
  /** Mốc bắt đầu của các lần thử do lịch hẹn (ms). */
  readonly starts: number[];
  readonly scheduler: ReconnectScheduler;
}

/** Lịch với mọi lần thử hỏng ngay; lần thử thứ `limited.at` (từ 0) nhận RATE_LIMITED `retryAfterMs` thay vì backoff. */
function failFast(random: () => number, limited?: { at: number; retryAfterMs: number }): FailFastRig {
  const timers = new ManualTimers();
  const starts: number[] = [];
  const now = (): number => timers.now;
  const scheduler: ReconnectScheduler = new ReconnectScheduler(timers, random, now, () => {
    starts.push(timers.now);
    if (limited !== undefined && starts.length === limited.at + 1) scheduler.scheduleAfter(limited.retryAfterMs);
    else scheduler.scheduleBackoff();
  });
  return { timers, starts, scheduler };
}

describe('backoffStep — khoảng cách tối thiểu', () => {
  it('lần theo mốc bắt đầu ≥ 1 s sau lần bắt đầu gần nhất; lần trước bắt đầu đúng mốc thì không bị đẩy', () => {
    expect(SLOT_MIN_SPACING_MS).toBe(1_000);
    // Lần trước bắt đầu đúng mốc của nó (kể cả lệch tối đa): cận không chạm, vẫn theo t0.
    expect(backoffStep(0, 0, 0, () => 0, 0).delayMs).toBe(1_000);
    expect(backoffStep(1, 0, 1_500, () => 0, 1_500).delayMs).toBe(1_500);
    expect(backoffStep(2, 0, 3_500, () => 0.999, 3_500).delayMs).toBe(2_500);
    expect(backoffStep(3, 0, 6_000, () => 0, 6_000).delayMs).toBe(2_000);
    // Lần trước bắt đầu muộn (RATE_LIMITED, pageshow, refresh chậm), các mốc đã qua: chờ đủ 1 s thay vì thử ngay.
    expect(backoffStep(1, 0, 21_000, () => 0.999, 21_000)).toEqual({ delayMs: 1_000, openTimeoutMs: 3_000 });
    expect(backoffStep(2, 0, 22_000, () => 0, 22_000).delayMs).toBe(1_000);
    expect(backoffStep(3, 0, 23_400, () => 0, 23_000).delayMs).toBe(600);
    // Lần trước chạy lâu hơn cận (treo tới hết hạn 3 s): mốc đã qua thì thử ngay như cũ.
    expect(backoffStep(1, 0, 4_000, () => 0, 1_000).delayMs).toBe(0);
    // Sau các mốc: không dùng cận này.
    expect(backoffStep(4, 0, 30_000, () => 0, 30_000).delayMs).toBe(RECONNECT_DELAY_MAX_MS);
  });
});

describe('ReconnectScheduler — khoảng cách tối thiểu', () => {
  it('trộn treo và hỏng ngay ở 3 lần đầu (8 tổ hợp): lần theo mốc ≤ max(lần trước hỏng, mốc + 500 ms), cách ≥ 1 s', () => {
    for (let mask = 0; mask < 8; mask += 1) {
      for (const random of randoms()) {
        const timers = new ManualTimers();
        const now = (): number => timers.now;
        const starts: number[] = [];
        const fails: number[] = [];
        const scheduler: ReconnectScheduler = new ReconnectScheduler(timers, random, now, (openTimeoutMs) => {
          const hang = ((mask >> starts.length) & 1) === 1;
          starts.push(timers.now);
          fails.push(timers.now + (hang ? openTimeoutMs : 0));
          if (hang) timers.setTimeout(() => scheduler.scheduleBackoff(), openTimeoutMs);
          else scheduler.scheduleBackoff();
        });
        scheduler.scheduleBackoff();
        timers.advance(20_000);
        RECONNECT_GRACE_SLOTS_MS.forEach((slot, n) => {
          if (n === 0) return;
          const start = starts[n] ?? Number.NaN;
          expect(start).toBeLessThanOrEqual(Math.max(fails[n - 1] ?? Number.NaN, slot + RECONNECT_SLOT_JITTER_MS));
          expect(start - (starts[n - 1] ?? Number.NaN)).toBeGreaterThanOrEqual(SLOT_MIN_SPACING_MS);
        });
      }
    }
  });

  it.each([0, 0.5, 0.999])(
    'random %s, RATE_LIMITED chờ 20 s ở mốc đầu rồi các lần sau hỏng ngay: các mốc đã qua không chạy dồn',
    (r) => {
      const { timers, starts, scheduler } = failFast(() => r, { at: 0, retryAfterMs: 20_000 });
      scheduler.scheduleBackoff(); // t0 = 0
      timers.advance(600_000);
      const slot0 = 1_000 + Math.round(r * RECONNECT_SLOT_JITTER_MS);
      expect(starts.slice(0, 5)).toEqual([slot0, slot0 + 20_000, slot0 + 21_000, slot0 + 22_000, slot0 + 23_000]);
      expect(minGap(starts)).toBeGreaterThanOrEqual(SLOT_MIN_SPACING_MS);
      expect(maxInWindow(starts, 60_000)).toBeLessThanOrEqual(8);
    },
  );

  it('lần thử không do lịch (pageshow sau bfcache) lúc các mốc đã qua: các lần kế cách nhau 1 s, không chạy dồn', () => {
    const { timers, starts, scheduler } = failFast(() => 0);
    scheduler.scheduleBackoff(); // t0 = 0
    timers.advance(4_000); // lần 0 (1 s), lần 1 (3 s) hỏng ngay; lần 2 hẹn lúc 5,5 s
    scheduler.cancel(); // pagehide
    timers.advance(120_000);
    const resumedAt = timers.now;
    scheduler.noteStart(); // pageshow: GameSocket.connect() bắt đầu ngay rồi hỏng ngay
    scheduler.scheduleBackoff();
    timers.advance(20_000);
    expect(starts).toEqual([1_000, 3_000, resumedAt + 1_000, resumedAt + 2_000, resumedAt + 14_000]);
  });
});
