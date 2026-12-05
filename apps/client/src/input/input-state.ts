// Trạng thái nút điều khiển dùng chung (ARCHITECTURE.md mục 6.3 kênh 3, AR-03): bàn phím và cảm ứng ghi bitmask
// `buttons` (bit theo `Buttons` của @dw/shared), `input-system` đọc ở mỗi bước cố định 50 ms. Không đi qua event bus.
// - Chốt "đã nhấn" (A-230): bit chuyển 0 → 1 được giữ tới lần `sample()` kế tiếp, nên bấm rồi nhả trong cùng một bước
//   vẫn được gửi.
// - Khoá (A-224, A-228): còn ít nhất một lý do khoá thì `sample()` trả 0; bật khoá thì nhả mọi bit đang giữ.
import { BUTTONS_PHASE1_MASK } from '@dw/shared';

export type InputSourceId = 'keyboard' | 'touch';
export type SuppressReason = 'window' | 'chat' | 'rotate';

export class InputState {
  private readonly held: Record<InputSourceId, number> = { keyboard: 0, touch: 0 };
  private latched = 0;
  private readonly reasons = new Set<SuppressReason>();
  private readonly releaseAllListeners = new Set<() => void>();

  /** Đặt các bit đang giữ của một nguồn; bit vừa chuyển 0 → 1 được chốt (không chốt khi đang khoá). */
  setHeld(source: InputSourceId, buttons: number): void {
    const prev = this.held[source];
    this.held[source] = buttons;
    if (this.reasons.size === 0) this.latched |= buttons & ~prev;
  }

  /** Có `source`: nhả các bit của nguồn đó. Không có: nhả mọi nguồn, xoá chốt và báo `onReleaseAll`. */
  release(source?: InputSourceId): void {
    if (source !== undefined) {
      this.held[source] = 0;
      return;
    }
    this.releaseAll();
  }

  /** Bật/tắt một lý do khoá. Bật thì nhả mọi bit của mọi nguồn và xoá chốt; hết mọi lý do thì xoá chốt còn sót. */
  suppress(reason: SuppressReason, on: boolean): void {
    if (on) {
      this.reasons.add(reason);
      this.releaseAll();
      return;
    }
    this.reasons.delete(reason);
    if (this.reasons.size === 0) this.latched = 0;
  }

  /** `(OR các nguồn | chốt) & BUTTONS_PHASE1_MASK`, rồi xoá chốt; đang khoá thì 0. */
  sample(): number {
    if (this.reasons.size > 0) {
      this.latched = 0;
      return 0;
    }
    const value = (this.held.keyboard | this.held.touch | this.latched) & BUTTONS_PHASE1_MASK;
    this.latched = 0;
    return value;
  }

  /** Đăng ký nghe "nhả tất cả" (`release()` không nguồn, `suppress(_, true)`, `reset()`); trả hàm huỷ. */
  onReleaseAll(fn: () => void): () => void {
    this.releaseAllListeners.add(fn);
    return () => {
      this.releaseAllListeners.delete(fn);
    };
  }

  get suppressed(): boolean {
    return this.reasons.size > 0;
  }

  /** Về trạng thái ban đầu khi rời màn Game: nhả mọi bit, bỏ mọi lý do khoá. */
  reset(): void {
    this.reasons.clear();
    this.releaseAll();
  }

  private releaseAll(): void {
    this.held.keyboard = 0;
    this.held.touch = 0;
    this.latched = 0;
    for (const fn of [...this.releaseAllListeners]) fn();
  }
}

/** Thể hiện duy nhất của client: bàn phím, cảm ứng và `GameDeps.input` dùng chung. */
export const inputState = new InputState();
