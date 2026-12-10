// Cổng tắt server (ARCHITECTURE.md mục 8.6; A-296): đóng ở hook sớm nhất của Nest (`onModuleDestroy` của
// GameShutdownService) và không bao giờ mở lại. Các điểm kiểm: engine.io `allowRequest` (HTTP 403), đầu handshake,
// dòng đầu đoạn đồng bộ của bước 10, bước 0 của InboundPipeline, handler disconnect và gỡ socket mồ côi.
import { Injectable } from '@nestjs/common';

@Injectable()
export class ShutdownGate {
  private closedAtMs: number | null = null;

  get closing(): boolean {
    return this.closedAtMs !== null;
  }

  /** Mốc đơn điệu lúc đóng (null khi còn mở). */
  get closedAt(): number | null {
    return this.closedAtMs;
  }

  /** Đóng cổng; true ở lần gọi đầu tiên, các lần sau không đổi gì. */
  close(nowMs: number): boolean {
    if (this.closedAtMs !== null) return false;
    this.closedAtMs = nowMs;
    return true;
  }
}
