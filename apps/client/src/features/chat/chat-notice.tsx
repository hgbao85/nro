// Dòng thông báo của khung chat (C5.1): `role="status"`, luôn có mặt khi mở rộng để trình đọc màn hình đọc được thay
// đổi; rỗng (không `data-code`) khi không có thông báo. `RATE_LIMITED` đếm ngược theo giây (`chat-format`) và tự xoá
// đúng lúc `until`; thông báo khác xoá khi sửa chữ hoặc gửi được (chat-input-row, chat-controller).
import { chatStore, type ChatNotice } from '../../state/chat-store';
import { useChatStore } from '../../state/hooks';
import { noticeText } from './chat-format';
import { useCountdown } from './use-now';

function clearIfCurrent(notice: ChatNotice | null): void {
  const chat = chatStore.getState();
  if (notice !== null && chat.notice === notice) chat.setNotice(null);
}

export function ChatNoticeLine() {
  const notice = useChatStore((s) => s.notice);
  const maxLen = useChatStore((s) => s.limits.maxLen);
  const until = notice?.until ?? null;
  const now = useCountdown(until, () => clearIfCurrent(notice));
  // Hạn đã qua lúc khung đang thu gọn: không hiện "0 giây" trong lúc chờ hiệu ứng xoá.
  const shown = notice !== null && (until === null || until > now) ? notice : null;
  return (
    <div
      className="dw-chat-notice"
      role="status"
      data-testid="chat-notice"
      data-code={shown?.code}
      data-until={shown === null || shown.until === null ? undefined : String(shown.until)}
    >
      {shown === null ? null : noticeText(shown, now, maxLen)}
    </div>
  );
}
