// Đa chạm qua Chrome DevTools Protocol (NT1-36, QA MOB-03): `Input.dispatchTouchEvent` nhận danh sách MỌI điểm đang chạm
// sau sự kiện; trình duyệt tự sinh nhấn/di chuyển/nhả cho từng điểm thay đổi so với lần trước. Vì vậy nhả một ngón mà
// giữ ngón kia = gửi `touchMove` chỉ còn ngón kia; `touchEnd` (danh sách rỗng) nhả tất cả. Chỉ dùng được trên Chromium.
import type { CDPSession, Page } from '@playwright/test';

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

export class CdpTouch {
  private constructor(private readonly cdp: CDPSession) {}

  static async open(page: Page): Promise<CdpTouch> {
    return new CdpTouch(await page.context().newCDPSession(page));
  }

  /** Thêm điểm mới (các điểm đang giữ phải có mặt trong `points`). */
  start(points: readonly TouchPoint[]): Promise<void> {
    return this.dispatch('touchStart', points);
  }

  /** Di chuyển các điểm; điểm vắng mặt so với lần trước được nhả. */
  move(points: readonly TouchPoint[]): Promise<void> {
    return this.dispatch('touchMove', points);
  }

  /** Nhả mọi điểm. */
  async end(): Promise<void> {
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  /** Kéo một điểm (đang giữ, cùng `others` đứng yên) từ vị trí hiện tại tới `to` qua `steps` bước. */
  async drag(
    from: TouchPoint,
    to: { x: number; y: number },
    steps = 4,
    others: readonly TouchPoint[] = [],
  ): Promise<TouchPoint> {
    let current = from;
    for (let i = 1; i <= steps; i += 1) {
      current = { id: from.id, x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
      await this.move([current, ...others]);
    }
    return current;
  }

  async detach(): Promise<void> {
    await this.cdp.detach();
  }

  private async dispatch(type: 'touchStart' | 'touchMove', points: readonly TouchPoint[]): Promise<void> {
    await this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({ id: p.id, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 })),
    });
  }
}
