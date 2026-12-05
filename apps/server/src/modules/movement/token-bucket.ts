// Token bucket dùng chung cho rate limit theo socket (PROTOCOL.md mục 7.2 lớp 1, mục 9): `move:input`
// (sức chứa INPUT_BUCKET_CAPACITY, nạp INPUT_MAX_PER_SEC), `map:ready` và `time:ping` (module session).
// Hàm thuần, thời gian là ms đơn điệu (GAME_CLOCK), không đọc đồng hồ tự do.

export interface TokenBucketState {
  tokens: number;
  /** ms đơn điệu của lần nạp gần nhất. */
  updatedAt: number;
}

/** Bucket đầy, dùng khi gắn socket. */
export function createTokenBucket(capacity: number, nowMs: number): TokenBucketState {
  return { tokens: capacity, updatedAt: nowMs };
}

/** Nạp theo thời gian trôi rồi lấy 1 token; hết token thì trả false và không trừ gì. */
export function takeToken(b: TokenBucketState, capacity: number, ratePerSec: number, nowMs: number): boolean {
  const elapsed = nowMs - b.updatedAt;
  if (elapsed > 0) {
    b.tokens = Math.min(capacity, b.tokens + (elapsed * ratePerSec) / 1000);
    b.updatedAt = nowMs;
  }
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** Số ms (làm tròn lên) tới khi có lại 1 token, tính từ lần nạp gần nhất; còn token thì 0, rỗng thì ≥ 1. */
export function msUntilToken(b: TokenBucketState, ratePerSec: number): number {
  if (b.tokens >= 1) return 0;
  return Math.max(1, Math.ceil(((1 - b.tokens) * 1000) / ratePerSec));
}
