// Offset làm mượt khi reconcile lệch 0,5–64 px (PROTOCOL.md mục 7.6): vị trí vẽ = vị trí dự đoán + offset,
// offset giảm tuyến tính về 0 trong RECONCILE_SMOOTH_MS kể từ lần cộng gần nhất.
import { RECONCILE_SMOOTH_MS } from '@dw/shared';
import type { Vec2 } from '../bridge/game-events';

export class VisualOffset {
  private x = 0;
  private y = 0;
  private startMs = 0;
  private active = false;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  /** Cộng một lần sửa `(ex, ey)` vào offset còn lại tại `nowMs`, rồi bắt đầu giảm lại từ `nowMs`. */
  add(ex: number, ey: number, nowMs: number): void {
    const rest = this.current(nowMs, this.scratch);
    this.x = rest.x + ex;
    this.y = rest.y + ey;
    this.startMs = nowMs;
    this.active = true;
  }

  /** Bỏ offset (snap ngay, đổi map). */
  reset(): void {
    this.x = 0;
    this.y = 0;
    this.active = false;
  }

  /** Offset tại `nowMs`, ghi vào `out` (không cấp phát) và trả lại `out`. */
  current(nowMs: number, out: Vec2): Vec2 {
    if (!this.active) {
      out.x = 0;
      out.y = 0;
      return out;
    }
    const k = Math.min(1, Math.max(0, 1 - (nowMs - this.startMs) / RECONCILE_SMOOTH_MS));
    if (k === 0) {
      this.reset();
      out.x = 0;
      out.y = 0;
      return out;
    }
    out.x = this.x * k;
    out.y = this.y * k;
    return out;
  }
}
