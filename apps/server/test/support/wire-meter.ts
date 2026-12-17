// Đo byte trên dây cho test integration của metrics dev (P1-35, PROTOCOL.md mục 6.7):
// - `meterWire`: đếm ở phía client bằng đúng công thức của server (`engineFrameBytes`): nghe `packet` (S→C) và
//   `packetCreate` (C→S, có mask) của engine.io-client. Mặc định chỉ bắt đầu đếm sau gói CONNECT của namespace `/game`
//   nhận từ server (gói đó và mọi gói trước nó không tính), giống server bắt đầu đo ở sự kiện `connection`; `from: 'open'`
//   đếm mọi gói từ gói `open` của engine.io. Phải gọi ngay sau `connectGame` (engine đã được tạo đồng bộ), trước khi
//   kết nối xong;
// - `startWireTap`: proxy TCP đếm byte thật mỗi chiều sau phần bắt tay HTTP (tới hết `\r\n\r\n` đầu tiên của mỗi chiều),
//   tức đúng byte khung WebSocket, để đối chiếu chính công thức với dây thật.
import * as net from 'node:net';
import { engineFrameBytes, SOCKET_NAMESPACE } from '@dw/shared';
import type { ClientSocket } from './game-client';

export interface WireCount {
  /** Byte S→C (client nhận). */
  down: number;
  /** Byte C→S (client gửi). */
  up: number;
  packetsDown: number;
  packetsUp: number;
}

interface EnginePacket {
  type: string;
  data?: unknown;
}

const CONNECT_PREFIX = `0${SOCKET_NAMESPACE},`;

export function meterWire(socket: ClientSocket, from: 'connect' | 'open' = 'connect'): WireCount {
  const count: WireCount = { down: 0, up: 0, packetsDown: 0, packetsUp: 0 };
  let counting = from === 'open';
  const engine = socket.io.engine;
  engine.on('packet', (packet: EnginePacket) => {
    if (!counting) {
      counting = packet.type === 'message' && typeof packet.data === 'string' && packet.data.startsWith(CONNECT_PREFIX);
      return;
    }
    count.down += engineFrameBytes(packet.data, false);
    count.packetsDown += 1;
  });
  engine.on('packetCreate', (packet: EnginePacket) => {
    if (!counting) return;
    count.up += engineFrameBytes(packet.data, true);
    count.packetsUp += 1;
  });
  return count;
}

export interface WireTap {
  /** Cổng của proxy trên 127.0.0.1. */
  readonly port: number;
  /** Byte TCP client → server sau bắt tay HTTP, cộng mọi kết nối qua proxy. */
  readonly up: number;
  /** Byte TCP server → client sau bắt tay HTTP. */
  readonly down: number;
  close(): Promise<void>;
}

const HEADER_END = Buffer.from('\r\n\r\n');

/** Byte của một chiều một kết nối, không tính phần header HTTP đầu tiên (request upgrade hoặc phản hồi 101). */
class LegCounter {
  bytes = 0;
  private head: Buffer | null = Buffer.alloc(0);

  add(chunk: Buffer): void {
    if (this.head === null) {
      this.bytes += chunk.length;
      return;
    }
    const joined = Buffer.concat([this.head, chunk]);
    const end = joined.indexOf(HEADER_END);
    if (end < 0) {
      this.head = joined;
      return;
    }
    this.head = null;
    this.bytes += joined.length - (end + HEADER_END.length);
  }
}

export async function startWireTap(targetPort: number): Promise<WireTap> {
  const sockets = new Set<net.Socket>();
  const legs: Array<{ up: LegCounter; down: LegCounter }> = [];
  const server = net.createServer((client) => {
    const upstream = net.connect(targetPort, '127.0.0.1');
    const leg = { up: new LegCounter(), down: new LegCounter() };
    legs.push(leg);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on('close', () => sockets.delete(s));
      s.on('error', () => undefined); // lỗi luôn kèm 'close'
    }
    const pipe = (from: net.Socket, to: net.Socket, counter: LegCounter): void => {
      from.on('data', (chunk: Buffer) => {
        counter.add(chunk);
        if (!to.destroyed) to.write(chunk);
      });
      from.on('end', () => to.end());
    };
    pipe(client, upstream, leg.up);
    pipe(upstream, client, leg.down);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('wire tap: không đọc được cổng');
  const sum = (pick: (l: { up: LegCounter; down: LegCounter }) => LegCounter): number =>
    legs.reduce((total, l) => total + pick(l).bytes, 0);
  return {
    port: address.port,
    get up() {
      return sum((l) => l.up);
    },
    get down() {
      return sum((l) => l.down);
    },
    close: async () => {
      for (const s of sockets) s.destroy();
      sockets.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
