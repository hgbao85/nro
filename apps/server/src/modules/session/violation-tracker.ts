// Đếm vi phạm của một socket (PROTOCOL.md mục 3.5, D-08, A-202): vòng đệm các lần được tính trong `windowMs`; đủ
// `kickCount` → kick (chỉ báo một lần). `RATE_LIMITED` và `INPUT_OVER_BUDGET` được tính tối đa 1 lần mỗi `mergeMs`
// cho mỗi cặp (event, mã); lần bị gộp chỉ tăng bộ đếm `suppressed` của cặp, trả về và đặt lại ở lần được tính kế tiếp.
// Hàm thuần: thời gian là ms đơn điệu do nơi gọi truyền vào.
import { ErrorCode, type ViolationCode } from '@dw/shared';

export interface ViolationOutcome {
  /** Lần này được cộng vào bộ đếm (và được ghi một dòng log). */
  counted: boolean;
  /** Vừa chạm ngưỡng kick (chỉ true đúng một lần). */
  kick: boolean;
  /** Số vi phạm được tính trong cửa sổ. */
  total: number;
  /** Số lần cùng cặp bị gộp kể từ dòng log trước (khi `counted`); số đang dồn (khi không được tính). */
  suppressed: number;
}

export interface ViolationTrackerOptions {
  kickCount: number;
  windowMs: number;
  mergeMs: number;
}

const MERGED_CODES: ReadonlySet<ViolationCode> = new Set<ViolationCode>([
  ErrorCode.RATE_LIMITED,
  ErrorCode.INPUT_OVER_BUDGET,
]);

interface PairState {
  lastCountedAt: number;
  suppressed: number;
}

export class ViolationTracker {
  private readonly entries: Array<{ at: number; code: ViolationCode }> = [];
  private readonly pairs = new Map<string, PairState>();
  private kicked = false;

  constructor(private readonly opts: ViolationTrackerOptions) {}

  record(code: ViolationCode, event: string, nowMs: number): ViolationOutcome {
    this.prune(nowMs);
    const key = `${event}\u0000${code}`;
    let pair = this.pairs.get(key);
    if (MERGED_CODES.has(code) && pair !== undefined && nowMs - pair.lastCountedAt < this.opts.mergeMs) {
      pair.suppressed += 1;
      return { counted: false, kick: false, total: this.entries.length, suppressed: pair.suppressed };
    }
    if (pair === undefined) {
      pair = { lastCountedAt: nowMs, suppressed: 0 };
      this.pairs.set(key, pair);
    }
    const suppressed = pair.suppressed;
    pair.lastCountedAt = nowMs;
    pair.suppressed = 0;
    this.entries.push({ at: nowMs, code });
    if (this.entries.length > this.opts.kickCount) this.entries.shift();
    const total = this.entries.length;
    const kick = !this.kicked && total >= this.opts.kickCount;
    if (kick) this.kicked = true;
    return { counted: true, kick, total, suppressed };
  }

  /** Số vi phạm theo mã trong cửa sổ (metadata audit `session.kick`, A-209). */
  counts(nowMs: number): Readonly<Partial<Record<ViolationCode, number>>> {
    this.prune(nowMs);
    const out: Partial<Record<ViolationCode, number>> = {};
    for (const { code } of this.entries) out[code] = (out[code] ?? 0) + 1;
    return out;
  }

  private prune(nowMs: number): void {
    while (this.entries.length > 0 && nowMs - (this.entries[0]?.at ?? nowMs) >= this.opts.windowMs)
      this.entries.shift();
  }
}
