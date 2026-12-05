// Adapter Socket.IO của NestJS cho `/game` (PROTOCOL.md mục 1.4): dựng `Server` từ chính bản `socket.io` mà @dw/server
// phụ thuộc (không gọi `super.createIOServer`): @nestjs/platform-socket.io có thể phân giải sang một bản socket.io khác,
// tự dựng Server bảo đảm kiểu, runtime và các hành vi nội bộ được dựa vào (Namespace._add, writeBuffer) cùng một bản.
// Gateway luôn dùng chung HTTP server của app (cổng 0); cổng khác → lỗi cấu hình.
// Namespace mặc định `/` (Socket.IO luôn tạo) không thuộc giao thức: mọi CONNECT tới `/` bị từ chối ngay, nên kết nối
// không qua handshake `/game` (và giới hạn kết nối theo IP, D-28) không thể ngồi lì; engine của nó bị đóng sau
// `connectTimeout` như mọi kết nối chưa vào được namespace nào (A-273).
import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, type ServerOptions } from 'socket.io';
import type { AppConfig } from '../../infra/config/app-config';
import { gameSocketOptions } from './game-socket.options';
import { toConnectError } from './handshake-rejection';
import { HANDSHAKE_ERROR_MESSAGE } from './socket-messages';

/** Từ chối mọi CONNECT tới namespace `/` bằng `connect_error` PROTOCOL_MISMATCH (A-273). */
export function rejectRootNamespace(server: Server): void {
  server.of('/').use((_socket, next) => {
    next(toConnectError('PROTOCOL_MISMATCH', HANDSHAKE_ERROR_MESSAGE.PROTOCOL_MISMATCH));
  });
}

export class GameIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly config: AppConfig,
  ) {
    super(app);
  }

  override createIOServer(port: number | undefined, options?: Partial<ServerOptions>): Server {
    if (port !== 0)
      throw new Error(`GameIoAdapter: gateway phải dùng chung HTTP server (cổng 0), nhận ${String(port)}`);
    const server = new Server(this.httpServer, { ...options, ...gameSocketOptions(this.config) });
    rejectRootNamespace(server);
    return server;
  }
}
