// Bản chép kênh system vào khung chat (PROTOCOL.md mục 5.14, A-294): chỉ `system:notice` kiểu `maintenance` được
// chép thành `chat:message { channel: 'system', text, ts }` (không có `from`), gửi ngay sau thông báo tới đúng những
// socket nhận thông báo. Hàm thuần, dùng chung cho OutboundPhase (lần kích hoạt đầu) và ChatService (báo tắt server).
import type { ChatMessagePayload, SystemNoticePayload } from '@dw/shared';

export function systemChatEcho(notice: SystemNoticePayload, ts: number): ChatMessagePayload | null {
  return notice.kind === 'maintenance' ? { channel: 'system', text: notice.text, ts } : null;
}
