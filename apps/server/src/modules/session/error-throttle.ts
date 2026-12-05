// Event `error` gửi về client tối đa 1 lần mỗi mã mỗi ERROR_EMIT_MIN_INTERVAL_MS (PROTOCOL.md mục 3.5, 5.16), để
// flood không bị khuếch đại thành flood ngược. Hàm thuần theo ms đơn điệu.
import { ERROR_EMIT_MIN_INTERVAL_MS, type ErrorCode } from '@dw/shared';

export class ErrorThrottle {
  private readonly lastAt = new Map<ErrorCode, number>();

  constructor(private readonly minIntervalMs: number = ERROR_EMIT_MIN_INTERVAL_MS) {}

  shouldEmit(code: ErrorCode, nowMs: number): boolean {
    const last = this.lastAt.get(code);
    if (last !== undefined && nowMs - last < this.minIntervalMs) return false;
    this.lastAt.set(code, nowMs);
    return true;
  }
}
