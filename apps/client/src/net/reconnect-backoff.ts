// Lịch tự nối lại của socket game (D-55, PROTOCOL.md mục 1.4, A-216, D-28). Client đặt `reconnection: false` cho
// Socket.IO; mọi lần nối lại đi qua MỘT bộ hẹn giờ ở đây. Mốc t0 = lúc hẹn backoff đầu tiên sau `reset()` (mất kết nối,
// hoặc lần kết nối đầu hỏng); r ∈ [0, 1), lệch ngẫu nhiên chỉ lên trên:
// - lần n = 0..3 (theo mốc): lúc max(bây giờ, t0 + RECONNECT_GRACE_SLOTS_MS[n] + r × RECONNECT_SLOT_JITTER_MS)
//   → 1–1,5; 3–3,5; 5,5–6; 8–8,5 s; hạn mở engine RECONNECT_OPEN_TIMEOUT_MS (3 s) để lần thử treo không ăn hết grace;
// - lần n ≥ 4: bây giờ + RECONNECT_DELAY_MAX_MS × (1 + r × RECONNECT_RANDOMIZATION_FACTOR) → 12–15 s sau lần hỏng,
//   hạn mở engine SOCKET_CONNECT_TIMEOUT_MS (10 s).
// Mốc tính từ t0 nên thời gian hỏng của từng lần không cộng dồn: mốc đã qua (lần trước hỏng chậm) thì thử ngay. Hỏng
// nhanh → 4 lần trước 10 s; mỗi lần treo tới hết hạn 3 s → 1–1,5; 4–4,5; 7–7,5 s. ≤ 8 lần trong mọi cửa sổ 60 s, cộng
// kết nối trước khi rớt là 9 < 10 lần/phút của D-28. `RATE_LIMITED` (`scheduleAfter`) không tiêu mốc.
// Lần theo mốc còn phải bắt đầu ≥ SLOT_MIN_SPACING_MS (1 s) sau lần bắt đầu thử gần nhất (mọi đường: theo mốc,
// RATE_LIMITED, connect/pageshow, Thử lại, refresh rồi nối lại), để sau một lần thử bắt đầu muộn (RATE_LIMITED chờ
// 20 s ở mốc đầu, pageshow sau bfcache, refresh chậm) các mốc đã qua không chạy dồn trong cùng một ms. Với mọi chuỗi
// lần theo mốc hỏng ngay hay treo tới hết hạn 3 s, cận này không bao giờ đẩy một lần ra quá max(lúc lần trước hỏng,
// mốc + 500 ms), nên lịch và các bảo đảm ở trên giữ nguyên.
import {
  RECONNECT_DELAY_MAX_MS,
  RECONNECT_GRACE_SLOTS_MS,
  RECONNECT_OPEN_TIMEOUT_MS,
  RECONNECT_RANDOMIZATION_FACTOR,
  RECONNECT_SLOT_JITTER_MS,
} from '@dw/shared';
import { SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
import type { Timers } from './game-socket-types';

/**
 * Khoảng tối thiểu (ms, hằng của client) từ lần bắt đầu thử gần nhất tới lần theo mốc kế. ≤ 1 000 để không đẩy lần nào
 * ra khỏi cửa sổ của mốc: lần theo mốc 2 bắt đầu muộn nhất lúc 7,5 s (sau hai lần treo 3 s), + 1 s = 8,5 s = mốc 3 +
 * lệch tối đa; lần 1 muộn nhất 4,5 s, + 1 s = 5,5 s ≤ mốc 2.
 */
export const SLOT_MIN_SPACING_MS = 1_000;

/** Một lần hẹn: chờ bao lâu (số nguyên ms, ≥ 0) và hạn mở engine của lần thử đó. */
export interface BackoffStep {
  readonly delayMs: number;
  readonly openTimeoutMs: number;
}

/**
 * Lần hẹn thứ `attempt` (từ 0) của đợt mất kết nối có mốc `outageStart`, xét lúc `now` (cùng gốc thời gian, ms);
 * `random()` trong [0, 1); `lastStart` = lúc bắt đầu lần thử gần nhất (mọi đường), mặc định chưa có.
 */
export function backoffStep(
  attempt: number,
  outageStart: number,
  now: number,
  random: () => number,
  lastStart = Number.NEGATIVE_INFINITY,
): BackoffStep {
  const r = Math.min(Math.max(random(), 0), 1);
  const n = Math.max(0, Math.floor(attempt));
  const slot = RECONNECT_GRACE_SLOTS_MS[n];
  if (slot === undefined) {
    const delayMs = Math.round(RECONNECT_DELAY_MAX_MS * (1 + r * RECONNECT_RANDOMIZATION_FACTOR));
    return { delayMs, openTimeoutMs: SOCKET_CONNECT_TIMEOUT_MS };
  }
  const at = Math.max(outageStart + slot + r * RECONNECT_SLOT_JITTER_MS, lastStart + SLOT_MIN_SPACING_MS);
  return { delayMs: Math.max(0, Math.round(at - now)), openTimeoutMs: RECONNECT_OPEN_TIMEOUT_MS };
}

/** Một lần thử chờ duy nhất; hẹn mới thay hẹn cũ. */
export class ReconnectScheduler {
  private pending: number | null = null;
  private attempts = 0;
  /** Mốc t0 của đợt mất kết nối hiện tại; `null` = chưa hẹn backoff nào kể từ `reset()`. */
  private outageStart: number | null = null;
  /** Lúc bắt đầu lần thử gần nhất kể từ `reset()` (hẹn của lịch này hoặc `noteStart()`); `null` = chưa có. */
  private lastStart: number | null = null;
  /** Hẹn đang chờ là hẹn backoff (đã tăng bộ đếm); huỷ trước khi chạy thì trả lại mốc đó. */
  private pendingSlot = false;

  constructor(
    private readonly timers: Timers,
    private readonly random: () => number,
    /** Đồng hồ đơn điệu (performance.now()), cùng gốc với hẹn giờ. */
    private readonly now: () => number,
    /** Chạy lần thử với hạn mở engine `openTimeoutMs` của lần đó. */
    private readonly run: (openTimeoutMs: number) => void,
  ) {}

  /** Số lần đã hẹn theo backoff kể từ lần `reset()` gần nhất. */
  get attempt(): number {
    return this.attempts;
  }

  get scheduled(): boolean {
    return this.pending !== null;
  }

  /**
   * Hẹn lần thử kế theo lịch (lần đầu sau `reset()` lấy mốc t0 = bây giờ); tăng bộ đếm; trả lần hẹn. Hẹn backoff đang
   * chờ (chưa chạy) bị thay và trả lại mốc của nó trước khi tính.
   */
  scheduleBackoff(): BackoffStep {
    this.cancel();
    const now = this.now();
    if (this.outageStart === null) this.outageStart = now;
    const lastStart = this.lastStart ?? Number.NEGATIVE_INFINITY;
    const step = backoffStep(this.attempts, this.outageStart, now, this.random, lastStart);
    this.attempts += 1;
    this.arm(step.delayMs, step.openTimeoutMs, true);
    return step;
  }

  /**
   * Ghi lúc bắt đầu một lần thử. `GameSocket` gọi ở MỌI lần bắt đầu (kể cả lần không do lịch hẹn: connect/pageshow,
   * Thử lại, refresh rồi nối lại), để lần theo mốc kế giữ khoảng cách tối thiểu với nó; hẹn của lịch tự ghi trước
   * khi `run`.
   */
  noteStart(): void {
    this.lastStart = this.now();
  }

  /** `RATE_LIMITED`: hẹn sau `delayMs`, không tăng bộ đếm (không tiêu mốc), hạn mở engine mặc định. */
  scheduleAfter(delayMs: number): void {
    this.cancel();
    this.arm(Math.max(0, delayMs), SOCKET_CONNECT_TIMEOUT_MS, false);
  }

  /**
   * Huỷ hẹn đang chờ. Hẹn backoff chưa chạy (pagehide, lần thử không do lịch thay nó) trả lại mốc: bộ đếm chỉ tính
   * các lần đã bắt đầu hoặc đang chờ, nên sau `pageshow` các mốc còn lại vẫn theo thứ tự.
   */
  cancel(): void {
    if (this.pending !== null) {
      this.timers.clearTimeout(this.pending);
      if (this.pendingSlot) this.attempts -= 1;
    }
    this.pending = null;
    this.pendingSlot = false;
  }

  /** Sau `session:welcome` hoặc bấm Thử lại: huỷ hẹn, đếm lại từ 0; lần mất kết nối sau lấy mốc t0 mới. */
  reset(): void {
    this.cancel();
    this.attempts = 0;
    this.outageStart = null;
    this.lastStart = null;
  }

  private arm(delayMs: number, openTimeoutMs: number, slot: boolean): void {
    this.pendingSlot = slot;
    this.pending = this.timers.setTimeout(() => {
      this.pending = null;
      this.pendingSlot = false;
      this.noteStart();
      this.run(openTimeoutMs);
    }, delayMs);
  }
}
