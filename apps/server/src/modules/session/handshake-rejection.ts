// Lỗi từ chối handshake mang mã `connect_error.data.code` (PROTOCOL.md mục 2.2, 2.3). `toConnectError` dựng đúng dạng
// Socket.IO chuyển cho client: `next(err)` với `err.message = code` và `err.data = { code, message, retryAfterMs? }`.
import type { ConnectErrorData, HandshakeErrorCode } from '@dw/shared';
import type { ExtendedError } from 'socket.io';

export class HandshakeRejection extends Error {
  constructor(
    readonly code: HandshakeErrorCode,
    readonly retryAfterMs?: number,
    /** Thay câu mặc định của mã (chỉ MAINTENANCE: nội dung thông báo bảo trì, A-210). */
    readonly publicMessage?: string,
  ) {
    super(code);
    this.name = 'HandshakeRejection';
  }
}

export function toConnectError(code: HandshakeErrorCode, message: string, retryAfterMs?: number): ExtendedError {
  const data: ConnectErrorData = { code, message, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
  return Object.assign(new Error(code), { data });
}
