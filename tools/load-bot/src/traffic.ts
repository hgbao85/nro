// Đếm byte trên dây phía bot (P1-35, PROTOCOL.md mục 6.7) bằng đúng công thức `engineFrameBytes` của server: sự kiện
// `packet` của engine.io (xuống, khung không mask) và `packetCreate` (lên, khung có mask 4 byte). Bắt đầu đếm SAU khi
// nhận gói CONNECT của namespace `/game` từ server (`0/game,…`), vì server chỉ đếm từ sự kiện `connection`, tức sau
// khi đã gửi CONNECT. Đếm thêm cửa sổ 1 giây để báo cáo byte lớn nhất trong một giây.
import { engineFrameBytes, SOCKET_NAMESPACE } from '@dw/shared';
import type { ByteCounters } from './analysis';

/** Gói engine.io tối thiểu mà bộ đếm cần (`packet.type`, `packet.data`). */
export interface EnginePacketLike {
  type: string;
  data?: unknown;
}

const CONNECT_PREFIX = `0${SOCKET_NAMESPACE},`;

export class ByteMeter {
  private counting = false;
  private down = 0;
  private up = 0;
  private packetsDown = 0;
  private packetsUp = 0;

  /** true khi đã nhận CONNECT của namespace và đang đếm. */
  get active(): boolean {
    return this.counting;
  }

  /** Gói server → client (`packet` của engine). */
  onDown(packet: EnginePacketLike): void {
    if (!this.counting) {
      if (packet.type === 'message' && typeof packet.data === 'string' && packet.data.startsWith(CONNECT_PREFIX)) {
        this.counting = true; // chính gói CONNECT không được server đếm
      }
      return;
    }
    this.down += engineFrameBytes(packet.data, false);
    this.packetsDown += 1;
  }

  /** Gói client → server (`packetCreate` của engine). */
  onUp(packet: EnginePacketLike): void {
    if (!this.counting) return;
    this.up += engineFrameBytes(packet.data, true);
    this.packetsUp += 1;
  }

  totals(): ByteCounters & { packetsDown: number; packetsUp: number } {
    return { down: this.down, up: this.up, packetsDown: this.packetsDown, packetsUp: this.packetsUp };
  }
}

/** Byte lớn nhất trong một giây: gọi `tick(totals)` mỗi giây trong cửa sổ đo. */
export class PerSecondMax {
  private last: ByteCounters | null = null;
  private maxDown = 0;
  private maxUp = 0;

  tick(now: ByteCounters, elapsedMs: number): void {
    if (this.last !== null && elapsedMs > 0) {
      const scale = 1000 / elapsedMs;
      this.maxDown = Math.max(this.maxDown, (now.down - this.last.down) * scale);
      this.maxUp = Math.max(this.maxUp, (now.up - this.last.up) * scale);
    }
    this.last = { down: now.down, up: now.up };
  }

  result(): { down: number; up: number } {
    return { down: Math.round(this.maxDown), up: Math.round(this.maxUp) };
  }
}
