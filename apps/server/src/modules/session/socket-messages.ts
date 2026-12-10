// Câu tiếng Việt đi kèm mã lỗi/lý do trên socket (PROTOCOL.md mục 2.3, 3.3, 5.15, 5.16). Chỉ để tham khảo:
// client không hiển thị `message`, luôn dịch theo mã (CLAUDE.md, chuỗi UI chỉ ở i18n/vi.ts).
// Ngoại lệ hiển thị nguyên văn: `system:notice.text` (PROTOCOL.md mục 5.14) — báo tắt server (A-297).
import type { ErrorCode, HandshakeErrorCode, KickReason, SystemNoticePayload } from '@dw/shared';

export const HANDSHAKE_ERROR_MESSAGE: Readonly<Record<HandshakeErrorCode, string>> = {
  PROTOCOL_MISMATCH: 'Đã có phiên bản mới, đang tải lại…',
  AUTH_EXPIRED: 'Phiên đăng nhập hết hạn',
  AUTH_INVALID: 'Phiên đăng nhập không hợp lệ',
  RATE_LIMITED: 'Kết nối quá nhanh, thử lại sau ít giây',
  ACCOUNT_BANNED: 'Tài khoản đã bị khoá',
  MAINTENANCE: 'Máy chủ đang bảo trì',
  CHARACTER_NOT_FOUND: 'Nhân vật không tồn tại',
  SERVER_FULL: 'Máy chủ đã đầy, vui lòng thử lại sau',
  INTERNAL: 'Máy chủ đang gặp sự cố',
};

export const KICK_MESSAGE: Readonly<Record<KickReason, string>> = {
  LOGGED_IN_ELSEWHERE: 'Tài khoản vừa đăng nhập ở nơi khác.',
  MAINTENANCE: 'Máy chủ bắt đầu bảo trì.',
  ACCOUNT_BANNED: 'Tài khoản đã bị khoá.',
  PROTOCOL_VIOLATION: 'Bị ngắt kết nối do gửi dữ liệu không hợp lệ.',
  SERVER_SHUTDOWN: 'Máy chủ đang khởi động lại.',
  IDLE_TIMEOUT: 'Bị ngắt kết nối vì không hoạt động quá lâu.',
  SESSION_REVOKED: 'Phiên đăng nhập đã kết thúc.',
  CHARACTER_DELETED: 'Nhân vật đã bị xoá.',
};

export const SOCKET_ERROR_MESSAGE: Readonly<Record<ErrorCode, string>> = {
  PROTOCOL_MISMATCH: HANDSHAKE_ERROR_MESSAGE.PROTOCOL_MISMATCH,
  AUTH_INVALID: HANDSHAKE_ERROR_MESSAGE.AUTH_INVALID,
  AUTH_EXPIRED: HANDSHAKE_ERROR_MESSAGE.AUTH_EXPIRED,
  ACCOUNT_BANNED: HANDSHAKE_ERROR_MESSAGE.ACCOUNT_BANNED,
  MAINTENANCE: HANDSHAKE_ERROR_MESSAGE.MAINTENANCE,
  CHARACTER_NOT_FOUND: HANDSHAKE_ERROR_MESSAGE.CHARACTER_NOT_FOUND,
  SERVER_FULL: HANDSHAKE_ERROR_MESSAGE.SERVER_FULL,
  RATE_LIMITED: 'Gửi quá nhanh',
  INTERNAL: HANDSHAKE_ERROR_MESSAGE.INTERNAL,
  INVALID_PAYLOAD: 'Dữ liệu không hợp lệ',
  PAYLOAD_TOO_LARGE: 'Dữ liệu quá lớn',
  UNKNOWN_EVENT: 'Sự kiện không được hỗ trợ',
  NOT_IN_GAME: 'Chưa vào bản đồ',
  SEQ_INVALID: 'Thứ tự input không hợp lệ',
  INPUT_OVER_BUDGET: 'Input vượt ngân sách di chuyển',
  MAP_MISMATCH: 'Bản đồ không khớp',
  CHAT_EMPTY: 'Tin nhắn trống',
  CHAT_TOO_LONG: 'Tin nhắn quá dài',
  CHAT_MUTED: 'Đang bị cấm chat',
};

/** Báo tắt server (ARCHITECTURE.md mục 8.6 bước 1, A-297): kèm bản chép kênh system (A-294), không đặt `ttlMs`. */
export const SHUTDOWN_NOTICE: SystemNoticePayload = {
  kind: 'maintenance',
  text: 'Máy chủ đang khởi động lại. Bạn sẽ được kết nối lại tự động.',
};
