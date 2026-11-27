// Mã lỗi REST và HTTP status lấy từ @dw/shared (PROTOCOL.md mục 10.2). Server chỉ thêm mô tả ngắn mặc định:
// client dịch theo `code` (CLAUDE.md: server trả mã lỗi, client dịch).
import type { ApiError, ApiErrorCode } from '@dw/shared';

export { API_ERROR_HTTP_STATUS as API_ERROR_STATUS, type ApiErrorCode } from '@dw/shared';

/** Phong bì lỗi REST `{ error: { code, message, details? } }` (PROTOCOL.md mục 10.1). */
export type ApiErrorBody = ApiError;
export type ApiErrorDetails = NonNullable<ApiError['error']['details']>;

export const API_ERROR_MESSAGE: Readonly<Record<ApiErrorCode, string>> = {
  VALIDATION_FAILED: 'Dữ liệu không hợp lệ',
  INVALID_JSON: 'Dữ liệu gửi lên không phải JSON hợp lệ',
  TERMS_NOT_ACCEPTED: 'Bạn cần đồng ý điều khoản sử dụng',
  NAME_INVALID: 'Tên nhân vật không hợp lệ',
  NAME_RESERVED: 'Tên nhân vật không được phép sử dụng',
  CONFIRM_NAME_MISMATCH: 'Tên xác nhận không khớp',
  RESET_TOKEN_INVALID: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn',
  AUTH_INVALID: 'Phiên đăng nhập không hợp lệ',
  AUTH_EXPIRED: 'Phiên đăng nhập đã hết hạn',
  INVALID_CREDENTIALS: 'Sai tài khoản hoặc mật khẩu',
  REFRESH_INVALID: 'Phiên đăng nhập không còn hiệu lực',
  ACCOUNT_BANNED: 'Tài khoản đã bị khoá',
  ORIGIN_FORBIDDEN: 'Nguồn yêu cầu không được phép',
  FORBIDDEN: 'Không có quyền thực hiện thao tác này',
  NOT_FOUND: 'Không tìm thấy',
  CHARACTER_NOT_FOUND: 'Không tìm thấy nhân vật',
  USERNAME_TAKEN: 'Tên đăng nhập đã được sử dụng',
  EMAIL_TAKEN: 'Email đã được sử dụng',
  TERMS_OUTDATED: 'Điều khoản đã được cập nhật',
  NAME_TAKEN: 'Tên nhân vật đã có người dùng',
  CHARACTER_LIMIT: 'Đã đạt số nhân vật tối đa',
  PAYLOAD_TOO_LARGE: 'Dữ liệu gửi lên quá lớn',
  RATE_LIMITED: 'Thao tác quá nhanh, thử lại sau',
  TOO_MANY_ATTEMPTS: 'Thử lại sau ít phút',
  INTERNAL: 'Lỗi máy chủ',
  MAINTENANCE: 'Máy chủ đang bảo trì',
  SERVICE_UNAVAILABLE: 'Máy chủ đang bận, thử lại sau',
};
