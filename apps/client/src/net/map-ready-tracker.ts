// Gửi `map:ready` và chờ ack cho đúng `map:enter` mới nhất (PROTOCOL.md mục 5.4, 5.8; D-29; A-231):
// - ack `{ ok: true }` của lần hiện tại → `onAccepted` (GameSocket mở cổng gameplay);
// - hết hạn ACK_TIMEOUT_MS, ack sai dạng hoặc mã khác → gửi lại sau 1 s (`RATE_LIMITED`: sau `retryAfterMs`), tới khi
//   có ack ok, có `map:enter` mới hoặc mất kết nối;
// - `MAP_MISMATCH` → chờ `map:enter` mới hơn tối đa ACK_TIMEOUT_MS; không có → `onUnresolvedMismatch` (không tự lặp).
// Ack của `map:enter` cũ hoặc tới sau khi mất kết nối bị bỏ (so thế hệ).
import { ACK_TIMEOUT_MS, AckResultSchema, type MapReadyPayload } from '@dw/shared';
import type { GameIoSocket, Timers } from './game-socket-types';

export const MAP_READY_RETRY_MS = 1_000;

export interface MapReadyTrackerDeps {
  readonly io: Pick<GameIoSocket, 'connected' | 'emitWithAckTimeout'>;
  readonly timers: Timers;
  readonly onAccepted: () => void;
  readonly onUnresolvedMismatch: (payload: MapReadyPayload) => void;
}

export class MapReadyTracker {
  private gen = 0;
  private pending: { readonly payload: MapReadyPayload; readonly gen: number } | null = null;
  private timer: number | null = null;

  constructor(private readonly deps: MapReadyTrackerDeps) {}

  /** `map:enter` mới: mọi ack/hẹn giờ của lần trước bị bỏ. */
  onMapEnter(): void {
    this.gen += 1;
    this.reset();
  }

  /** Map đã dựng xong: gửi `map:ready` cho `map:enter` mới nhất. */
  send(payload: MapReadyPayload): void {
    this.clearTimer();
    this.pending = { payload, gen: this.gen };
    this.emit();
  }

  /** Mất kết nối hoặc đóng: bỏ lần chờ hiện tại (kết nối mới luôn có `map:enter` mới). */
  reset(): void {
    this.pending = null;
    this.clearTimer();
  }

  private emit(): void {
    const pending = this.pending;
    if (pending === null || !this.deps.io.connected) return;
    this.deps.io.emitWithAckTimeout('map:ready', pending.payload, ACK_TIMEOUT_MS, (err, res) =>
      this.onAck(pending.gen, err, res),
    );
  }

  private isCurrent(gen: number): boolean {
    return gen === this.gen && this.pending?.gen === gen && this.deps.io.connected;
  }

  private onAck(gen: number, err: Error | null, res: unknown): void {
    if (!this.isCurrent(gen)) return;
    const parsed = err === null ? AckResultSchema.safeParse(res) : null;
    const ack = parsed?.success === true ? parsed.data : null;
    if (ack === null) {
      this.retry(MAP_READY_RETRY_MS); // hết hạn chờ ack hoặc ack sai dạng
    } else if (ack.ok) {
      this.reset();
      this.deps.onAccepted();
    } else if (ack.code === 'MAP_MISMATCH') {
      this.awaitNewerMapEnter(gen);
    } else {
      this.retry(ack.code === 'RATE_LIMITED' ? (ack.retryAfterMs ?? MAP_READY_RETRY_MS) : MAP_READY_RETRY_MS);
    }
  }

  private awaitNewerMapEnter(gen: number): void {
    this.arm(ACK_TIMEOUT_MS, () => {
      const pending = this.pending;
      if (pending !== null && this.isCurrent(gen)) this.deps.onUnresolvedMismatch(pending.payload);
    });
  }

  private retry(delayMs: number): void {
    this.arm(delayMs, () => this.emit());
  }

  private arm(delayMs: number, fn: () => void): void {
    this.clearTimer();
    this.timer = this.deps.timers.setTimeout(() => {
      this.timer = null;
      fn();
    }, delayMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) this.deps.timers.clearTimeout(this.timer);
    this.timer = null;
  }
}
