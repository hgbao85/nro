// Áp lực ngược của snapshot (PROTOCOL.md mục 6.5 ý 3): đọc số packet đang chờ trong bộ đệm ghi engine.io của socket.
// engine.io khai báo `Socket.writeBuffer` là private nên đọc qua `Reflect.get`; không có mảng (transport lạ, socket giả)
// thì coi như 0 để không bao giờ chặn snapshot vì thiếu thông tin.
import type { GameSocket } from './game-socket.types';

export function writeBufferLength(socket: Pick<GameSocket, 'conn'>): number {
  const conn: unknown = socket.conn;
  if (typeof conn !== 'object' || conn === null) return 0;
  const buffer: unknown = Reflect.get(conn, 'writeBuffer');
  return Array.isArray(buffer) ? buffer.length : 0;
}
