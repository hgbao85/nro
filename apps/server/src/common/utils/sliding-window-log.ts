// Cửa sổ trượt dạng nhật ký mốc (D-11, A-291): hạn mức chat 5 tin / 10 s lưu trên `PlayerEntity`, nên còn nguyên qua
// nối lại trong grace. Hàm thuần: mốc là ms đơn điệu (GAME_CLOCK) do nơi gọi đưa vào, không đọc đồng hồ.

/** Mốc của các lần đã được phép, cũ → mới, tối đa `limit` phần tử sau mỗi lần gọi `takeSlidingWindow`. */
export interface SlidingWindowLog {
  readonly stamps: number[];
}

export type SlidingWindowResult = { ok: true } | { ok: false; retryAfterMs: number };

export function createSlidingWindowLog(): SlidingWindowLog {
  return { stamps: [] };
}

/**
 * Cho phép khi trong `windowMs` gần nhất có < `limit` lần đã được phép; chỉ lần được phép mới ghi mốc.
 * Mốc có `now − stamp ≥ windowMs` đã hết hạn. Từ chối → retryAfterMs = ceil(oldest + windowMs − now), tối thiểu 1.
 */
export function takeSlidingWindow(
  log: SlidingWindowLog,
  nowMs: number,
  limit: number,
  windowMs: number,
): SlidingWindowResult {
  const stamps = log.stamps;
  let expired = 0;
  while (expired < stamps.length && nowMs - (stamps[expired] ?? nowMs) >= windowMs) expired += 1;
  if (expired > 0) stamps.splice(0, expired);
  if (stamps.length < limit) {
    stamps.push(nowMs);
    return { ok: true };
  }
  const oldest = stamps[0] ?? nowMs;
  return { ok: false, retryAfterMs: Math.max(1, Math.ceil(oldest + windowMs - nowMs)) };
}
