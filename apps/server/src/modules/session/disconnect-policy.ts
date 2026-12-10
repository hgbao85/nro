// Xử lý entity khi socket ngắt (PROTOCOL.md mục 2.8; D-10, D-26; A-285). Đúng chữ D-26: chỉ ngắt chủ động của client
// (`client namespace disconnect`: đăng xuất, pagehide, về chọn nhân vật, đổi tài khoản, lỗi chặn ở client) lưu + gỡ
// ngay; mọi lý do khác (`transport close`, `transport error` — kể cả message quá 1 KB —, `ping timeout`, `parse error`,
// `server namespace disconnect`, `server shutting down`, `forced close`, `forced server close`) giữ entity LINKDEAD
// trong RECONNECT_GRACE_MS.
// Thứ tự ưu tiên ở nơi gọi (SessionLifecycle.onDisconnect): đang tắt server → không làm gì; phiên bị thay thế hoặc không
// còn giữ entity → không làm gì; đã bị kick → leave('kicked'); còn lại theo `disconnectAction`.
import type { DisconnectReason } from 'socket.io';

export type DisconnectAction = 'leave' | 'linkdead';

/** D-26: chỉ ngắt chủ động của client lưu + gỡ ngay; mọi lý do khác giữ entity LINKDEAD trong RECONNECT_GRACE_MS. */
export const LEAVE_REASONS: ReadonlySet<DisconnectReason> = new Set<DisconnectReason>(['client namespace disconnect']);

export function disconnectAction(reason: DisconnectReason): DisconnectAction {
  return LEAVE_REASONS.has(reason) ? 'leave' : 'linkdead';
}
