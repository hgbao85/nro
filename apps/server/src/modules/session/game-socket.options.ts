// Tuỳ chọn engine của Socket.IO `/game` (PROTOCOL.md mục 1.4, 3.6, 11.5): đi qua GameIoAdapter vì option của decorator
// `@WebSocketGateway` được đọc trước khi có cấu hình zod. Không bật `connectionStateRecovery` (resume do server tự quản).
// WebSocket không chịu CORS nên tự kiểm header `Origin`: có mà không nằm trong CORS_ORIGINS → HTTP 403; không có
// (client không phải trình duyệt) → cho qua. `connectTimeout` ngắn hơn mặc định 45 s của thư viện nhưng dài hơn hạn
// tổng handshake (A-273).
import { SOCKET_PATH } from '@dw/shared';
import type { ServerOptions } from 'socket.io';
import type { AppConfig } from '../../infra/config/app-config';
import { SOCKET_CONNECT_TIMEOUT_MS } from './session.constants';

export type AllowRequest = NonNullable<ServerOptions['allowRequest']>;

export function createOriginCheck(origins: readonly string[]): AllowRequest {
  const allowed = new Set(origins);
  return (req, callback) => {
    const origin = req.headers.origin;
    if (origin !== undefined && !allowed.has(origin)) {
      callback('ORIGIN_FORBIDDEN', false);
      return;
    }
    callback(null, true);
  };
}

export function gameSocketOptions(config: AppConfig): Partial<ServerOptions> {
  return {
    path: SOCKET_PATH,
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: config.SOCKET_MAX_PAYLOAD_BYTES,
    pingInterval: config.SOCKET_PING_INTERVAL_MS,
    pingTimeout: config.SOCKET_PING_TIMEOUT_MS,
    connectTimeout: SOCKET_CONNECT_TIMEOUT_MS,
    perMessageDeflate: false,
    serveClient: false,
    cors: { origin: [...config.CORS_ORIGINS], credentials: false },
    allowRequest: createOriginCheck(config.CORS_ORIGINS),
  };
}
