import { describe, expect, it } from 'vitest';
import { createSlidingWindowLog, takeSlidingWindow } from './sliding-window-log';

const LIMIT = 5;
const WINDOW = 10_000;

describe('takeSlidingWindow (D-11, A-291)', () => {
  it('cho phép đúng `limit` lần trong cửa sổ, lần sau bị từ chối', () => {
    const log = createSlidingWindowLog();
    for (let i = 0; i < LIMIT; i++)
      expect(takeSlidingWindow(log, 1_000 + i * 100, LIMIT, WINDOW)).toEqual({ ok: true });
    expect(takeSlidingWindow(log, 1_500, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 9_500 });
    expect(log.stamps).toEqual([1_000, 1_100, 1_200, 1_300, 1_400]);
  });

  it('mốc cũ đúng `windowMs` đã hết hạn', () => {
    const log = createSlidingWindowLog();
    for (let i = 0; i < LIMIT; i++) takeSlidingWindow(log, 0, LIMIT, WINDOW);
    expect(takeSlidingWindow(log, WINDOW - 1, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 1 });
    expect(takeSlidingWindow(log, WINDOW, LIMIT, WINDOW)).toEqual({ ok: true });
    expect(log.stamps).toEqual([WINDOW]);
  });

  it('lần bị từ chối không ghi mốc (không kéo dài thời gian chờ)', () => {
    const log = createSlidingWindowLog();
    for (let i = 0; i < LIMIT; i++) takeSlidingWindow(log, i * 1_000, LIMIT, WINDOW);
    for (let t = 5_000; t < 10_000; t += 500) {
      const r = takeSlidingWindow(log, t, LIMIT, WINDOW);
      expect(r).toEqual({ ok: false, retryAfterMs: 10_000 - t });
    }
    expect(log.stamps).toHaveLength(LIMIT);
    // Mốc đầu (0) hết hạn đúng lúc 10 000: chỉ một chỗ trống mở ra.
    expect(takeSlidingWindow(log, 10_000, LIMIT, WINDOW)).toEqual({ ok: true });
    expect(takeSlidingWindow(log, 10_000, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 1_000 });
  });

  it('retryAfterMs làm tròn lên và tối thiểu 1', () => {
    const log = createSlidingWindowLog();
    for (let i = 0; i < LIMIT; i++) takeSlidingWindow(log, 0.5, LIMIT, WINDOW);
    expect(takeSlidingWindow(log, 3.75, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 9_997 });
    expect(takeSlidingWindow(log, 10_000.25, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 1 });
    expect(takeSlidingWindow(log, 10_000.5, LIMIT, WINDOW)).toEqual({ ok: true });
  });

  it('cửa sổ trượt: chỗ trống mở dần theo từng mốc cũ hết hạn', () => {
    const log = createSlidingWindowLog();
    const at = [0, 2_000, 4_000, 6_000, 8_000];
    for (const t of at) expect(takeSlidingWindow(log, t, LIMIT, WINDOW).ok).toBe(true);
    expect(takeSlidingWindow(log, 9_000, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 1_000 });
    expect(takeSlidingWindow(log, 10_000, LIMIT, WINDOW).ok).toBe(true);
    expect(takeSlidingWindow(log, 11_000, LIMIT, WINDOW)).toEqual({ ok: false, retryAfterMs: 1_000 });
    expect(takeSlidingWindow(log, 12_000, LIMIT, WINDOW).ok).toBe(true);
    expect(log.stamps).toEqual([4_000, 6_000, 8_000, 10_000, 12_000]);
  });

  it('log mới rỗng; mỗi log độc lập', () => {
    const a = createSlidingWindowLog();
    const b = createSlidingWindowLog();
    expect(a.stamps).toEqual([]);
    for (let i = 0; i < LIMIT; i++) takeSlidingWindow(a, 0, LIMIT, WINDOW);
    expect(takeSlidingWindow(a, 0, LIMIT, WINDOW).ok).toBe(false);
    expect(takeSlidingWindow(b, 0, LIMIT, WINDOW).ok).toBe(true);
  });
});
