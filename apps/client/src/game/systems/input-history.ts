// Lịch sử input chưa được server xác nhận của nhân vật mình (PROTOCOL.md mục 7.6): mỗi bước cố định lưu
// `{ seq, buttons, state sau bước }` trong vòng đệm cố định (không cấp phát lại ở mỗi bước).
// `dropThrough(ackSeq)` bỏ các input ≤ ackSeq nhưng giữ lại trạng thái tại đúng `ackSeq` làm gốc reconcile
// (bộ đếm coyote, jump buffer, jumpHeld của server không đi trên dây).
import type { PlayerPhysicsState } from '@dw/shared';

/** Trần số input chờ xác nhận (256 bước = 12,8 s không có ack); đầy thì bỏ input cũ nhất. */
export const MAX_PENDING_INPUTS = 256;

interface HistoryEntry {
  seq: number;
  buttons: number;
  state: PlayerPhysicsState;
}

export type PendingInput = Readonly<Pick<HistoryEntry, 'seq' | 'buttons'>>;

export class InputHistory {
  private readonly ring: (HistoryEntry | undefined)[] = new Array<HistoryEntry | undefined>(MAX_PENDING_INPUTS);
  private head = 0;
  private count = 0;
  private ackedSeq = -1;
  private ackedState: PlayerPhysicsState | null = null;

  /** Thêm input vừa gửi (seq tăng ngặt) và trạng thái dự đoán sau bước đó. */
  push(seq: number, buttons: number, state: PlayerPhysicsState): void {
    if (this.count === MAX_PENDING_INPUTS) {
      this.head = (this.head + 1) % MAX_PENDING_INPUTS;
      this.count--;
    }
    const index = (this.head + this.count) % MAX_PENDING_INPUTS;
    const entry = this.ring[index];
    if (entry === undefined) {
      this.ring[index] = { seq, buttons, state };
    } else {
      entry.seq = seq;
      entry.buttons = buttons;
      entry.state = state;
    }
    this.count++;
  }

  /** Bỏ mọi input có seq ≤ `ackSeq`; trạng thái tại `ackSeq` (nếu có) được giữ cho `stateAt(ackSeq)`. */
  dropThrough(ackSeq: number): void {
    while (this.count > 0) {
      const entry = this.ring[this.head];
      if (entry === undefined || entry.seq > ackSeq) break;
      if (entry.seq === ackSeq) {
        this.ackedSeq = entry.seq;
        this.ackedState = entry.state;
      }
      this.head = (this.head + 1) % MAX_PENDING_INPUTS;
      this.count--;
    }
  }

  /** Trạng thái sau bước `seq`: input còn chờ hoặc input vừa được xác nhận gần nhất; không có thì `undefined`. */
  stateAt(seq: number): PlayerPhysicsState | undefined {
    if (seq === this.ackedSeq && this.ackedState !== null) return this.ackedState;
    for (let i = 0; i < this.count; i++) {
      const entry = this.ring[(this.head + i) % MAX_PENDING_INPUTS];
      if (entry !== undefined && entry.seq === seq) return entry.state;
    }
    return undefined;
  }

  /** Các input còn chờ xác nhận, theo thứ tự gửi. */
  *pending(): IterableIterator<PendingInput> {
    for (let i = 0; i < this.count; i++) {
      const entry = this.ring[(this.head + i) % MAX_PENDING_INPUTS];
      if (entry !== undefined) yield entry;
    }
  }

  /**
   * Chạy lại mọi input còn chờ từ `from` (reconcile), ghi đè trạng thái lưu của từng input; trả trạng thái cuối.
   */
  replay(
    from: PlayerPhysicsState,
    step: (state: PlayerPhysicsState, buttons: number) => PlayerPhysicsState,
  ): PlayerPhysicsState {
    let state = from;
    for (let i = 0; i < this.count; i++) {
      const entry = this.ring[(this.head + i) % MAX_PENDING_INPUTS];
      if (entry === undefined) continue;
      state = step(state, entry.buttons);
      entry.state = state;
    }
    return state;
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
    this.ackedSeq = -1;
    this.ackedState = null;
  }

  /** Số input còn chờ xác nhận. */
  get size(): number {
    return this.count;
  }
}
