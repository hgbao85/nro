// Chữ hiển thị của khung chat (P1-45, C5.1): bộ đếm ký tự, đếm ngược của hạn mức, thông báo theo mã, tiền tố dòng.
// Thuần TS, không React. Nội dung tin và tên người gửi không bao giờ đi qua `format` mẫu nào khác ngoài chỗ điền
// `{label}`; component hiển thị kết quả dạng text node (PROTOCOL.md mục 11.4), không bao giờ là HTML.
import { chatLength, normalizeChatText } from '@dw/shared';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import type { ChatLine, ChatNotice } from '../../state/chat-store';

/** Độ dài tính như server: số code point sau `normalizeChatText` (PROTOCOL.md mục 11.4). */
export function draftLength(draft: string): number {
  return chatLength(normalizeChatText(draft));
}

/** "n/max" của `chat-counter`. */
export function counterText(n: number, max: number): string {
  return format(vi.chat.counter, { n, max });
}

/** Số giây còn lại của hạn chờ, làm tròn lên: `ceil((until − now) / 1000)`, không âm. */
export function countdownSeconds(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/** Thông báo của `chat-notice`; `now` cùng đồng hồ với `notice.until` (performance.now()). */
export function noticeText(notice: ChatNotice, now: number, maxLen: number): string {
  const texts = vi.chat.notice;
  switch (notice.code) {
    case 'RATE_LIMITED':
      return format(texts.RATE_LIMITED, { s: countdownSeconds(notice.until ?? now, now) });
    case 'CHAT_TOO_LONG':
      return format(texts.CHAT_TOO_LONG, { max: maxLen });
    case 'CHAT_EMPTY':
      return texts.CHAT_EMPTY;
    case 'OFFLINE':
      return texts.OFFLINE;
    case 'SEND_FAILED':
      return texts.SEND_FAILED;
  }
}

/** Tiền tố của một dòng: "Hệ thống:" ở kênh system, "tên:" ở kênh map; `null` khi không có người gửi. */
export function linePrefix(line: Pick<ChatLine, 'channel' | 'fromLabel'>): string | null {
  if (line.channel === 'system') return vi.chat.system;
  return line.fromLabel === null ? null : format(vi.chat.from, { label: line.fromLabel });
}

/** Chữ của huy hiệu tin mới: số, tối đa "99+" để huy hiệu không làm rộng nút. */
export function unreadBadgeText(unread: number): string {
  return unread > 99 ? '99+' : String(unread);
}
