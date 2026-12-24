// Tiện ích test cho lịch nối lại D-55 (reconnect-backoff*.spec.ts, game-socket-reconnect-schedule.spec.ts): dãy giả
// ngẫu nhiên có hạt giống, đếm lần bắt đầu trong cửa sổ trượt, khoảng nhỏ nhất giữa hai lần bắt đầu. Chỉ test import.

/** Dãy giả ngẫu nhiên có hạt giống, trong [0, 1). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Giá trị biên (0, giữa, gần 1) và 50 dãy có hạt giống; tạo mới mỗi lần gọi vì dãy có trạng thái. */
export function randoms(): (() => number)[] {
  return [() => 0, () => 0.5, () => 0.999, ...Array.from({ length: 50 }, (_, i) => lcg(i + 1))];
}

/** Số lần bắt đầu nhiều nhất trong một cửa sổ nửa mở dài `windowMs` (`starts` tăng dần). */
export function maxInWindow(starts: readonly number[], windowMs: number): number {
  let best = 0;
  starts.forEach((t, i) => {
    let n = 0;
    while ((starts[i + n] ?? Number.POSITIVE_INFINITY) < t + windowMs) n += 1;
    best = Math.max(best, n);
  });
  return best;
}

/** Khoảng nhỏ nhất giữa hai lần bắt đầu liên tiếp (`starts` tăng dần; < 2 phần tử → Infinity). */
export const minGap = (starts: readonly number[]): number =>
  Math.min(...starts.slice(1).map((t, i) => t - (starts[i] ?? Number.NaN)));
