// Hằng số nội bộ của module session (không gửi cho client, không qua env): presence (DATABASE.md mục 10.1,
// A-212), gộp log vi phạm (A-202), hạn handshake và socket mồ côi (A-196), chờ bản lưu đang chờ (AR-14), dấu thu
// hồi/khoá/xoá cho lần kiểm lại ở bước 10 (A-272), hạn CONNECT của engine (A-273).

/** TTL hash `presence:acc:{accountId}` (PEXPIRE), làm mới mỗi PRESENCE_REFRESH_MS. */
export const PRESENCE_TTL_MS = 60_000;
export const PRESENCE_REFRESH_MS = 20_000;
/** Thành viên `online:chars` có điểm cũ hơn mốc này bị xoá ở lần làm mới. */
export const ONLINE_STALE_MS = 60_000;
/** `RATE_LIMITED`/`INPUT_OVER_BUDGET`: tối đa 1 vi phạm được tính mỗi cặp (event, mã) trong khoảng này. */
export const VIOLATION_MERGE_MS = 1_000;
/** Chờ bản lưu đang chờ của nhân vật trước khi nạp lại từ DB (ARCHITECTURE.md AR-14). */
export const PENDING_SAVE_WAIT_MS = 5_000;
/** Độ dài tối đa của tên event ghi vào log và trường `event` của `error` (A-201). */
export const EVENT_NAME_LOG_MAX = 32;
/** Hạn tổng của handshake, gồm mọi lần chờ Redis/DB/khoá/bản lưu/thông báo (A-196). */
export const HANDSHAKE_DEADLINE_MS = 8_000;
/** Socket đã gắn entity mà chưa có sự kiện `connection` sau khoảng này thì bị gỡ (A-196). */
export const ORPHAN_ATTACH_TIMEOUT_MS = 5_000;
/**
 * Thời gian giữ dấu "sid vừa bị thu hồi / tài khoản vừa bị khoá / nhân vật vừa bị xoá" cho lần kiểm lại ở đoạn đồng bộ
 * của bước 10 (A-272): ≥ hạn tổng handshake, nên mọi handshake đang chạy lúc event tới đều thấy dấu.
 */
export const HANDSHAKE_TOMBSTONE_MS = HANDSHAKE_DEADLINE_MS + 1_000;
/**
 * `connectTimeout` của Socket.IO (A-273): kết nối engine chưa vào được namespace nào sau khoảng này thì bị đóng
 * (mặc định của thư viện là 45 s). Lớn hơn hạn tổng handshake để không cắt handshake hợp lệ đang chạy.
 */
export const SOCKET_CONNECT_TIMEOUT_MS = HANDSHAKE_DEADLINE_MS + 4_000;
