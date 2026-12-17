// Đếm byte và packet WebSocket của từng socket `/game` cho metrics dev (P1-35; PROTOCOL.md mục 6.7; ARCHITECTURE.md
// mục 16.2): nghe `packetCreate` (S→C) và `packet` (C→S) của engine.io trên `socket.conn`, tính bằng `engineFrameBytes`
// của @dw/shared (cùng công thức với `tools/load-bot`; chiều lên có mask). Bắt đầu đếm từ sự kiện `connection` của
// namespace, tức sau gói CONNECT: `session:welcome` và `map:enter` đã được tính. Ngắt kết nối thì socket rời danh sách
// nhưng tổng vẫn giữ byte (kể cả gói cuối tới sau `disconnect`). Chỉ MetricsService ở development mới gọi `track`, nên
// production không gắn listener nào. Không đọc nội dung gói ngoài độ dài.
import { type DevMetricsClient, engineFrameBytes } from '@dw/shared';
import type { GameClock } from './clock';
import type { GameSocket } from './game-socket.types';

/** Phần của packet engine.io mà meter đọc. */
interface EnginePacket {
  data?: unknown;
}

export interface TrafficTotals {
  bytesSent: number;
  bytesRecv: number;
  packetsSent: number;
  packetsRecv: number;
  /** Tổng thời gian kết nối (ms) của mọi socket đã đo, gồm socket đã ngắt. */
  clientMs: number;
}

interface ClientTraffic {
  eid: number;
  connectedAt: number;
  bytesSent: number;
  bytesRecv: number;
  packetsSent: number;
  packetsRecv: number;
}

export class TrafficMeter {
  private bytesSent = 0;
  private bytesRecv = 0;
  private packetsSent = 0;
  private packetsRecv = 0;
  private closedClientMs = 0;
  private readonly open = new Map<string, ClientTraffic>();

  constructor(private readonly clock: GameClock) {}

  /** Số socket đang được đo. */
  get trackedCount(): number {
    return this.open.size;
  }

  /** Bắt đầu đo `socket` (gọi một lần, ở `connection`); `eid` của entity gắn với socket, chỉ để hiển thị. */
  track(socket: GameSocket, eid: number): void {
    if (this.open.has(socket.id)) return;
    const entry: ClientTraffic = {
      eid,
      connectedAt: this.clock.now(),
      bytesSent: 0,
      bytesRecv: 0,
      packetsSent: 0,
      packetsRecv: 0,
    };
    this.open.set(socket.id, entry);
    socket.conn.on('packetCreate', (packet: EnginePacket) => {
      const bytes = engineFrameBytes(packet.data, false);
      entry.bytesSent += bytes;
      entry.packetsSent += 1;
      this.bytesSent += bytes;
      this.packetsSent += 1;
    });
    socket.conn.on('packet', (packet: EnginePacket) => {
      const bytes = engineFrameBytes(packet.data, true);
      entry.bytesRecv += bytes;
      entry.packetsRecv += 1;
      this.bytesRecv += bytes;
      this.packetsRecv += 1;
    });
    socket.once('disconnect', () => {
      if (this.open.get(socket.id) !== entry) return;
      this.open.delete(socket.id);
      this.closedClientMs += Math.max(0, this.clock.now() - entry.connectedAt);
    });
  }

  /** Tổng cộng dồn tới `nowMs` (socket đang mở tính thời gian kết nối tới `nowMs`). */
  totals(nowMs: number): TrafficTotals {
    let clientMs = this.closedClientMs;
    for (const c of this.open.values()) clientMs += Math.max(0, nowMs - c.connectedAt);
    return {
      bytesSent: this.bytesSent,
      bytesRecv: this.bytesRecv,
      packetsSent: this.packetsSent,
      packetsRecv: this.packetsRecv,
      clientMs,
    };
  }

  /** Số đo từng socket đang mở, theo thứ tự bắt đầu đo. */
  clients(nowMs: number): DevMetricsClient[] {
    return [...this.open.values()].map((c) => ({
      eid: c.eid,
      connectedMs: Math.max(0, nowMs - c.connectedAt),
      bytesSent: c.bytesSent,
      bytesRecv: c.bytesRecv,
      packetsSent: c.packetsSent,
      packetsRecv: c.packetsRecv,
    }));
  }
}
