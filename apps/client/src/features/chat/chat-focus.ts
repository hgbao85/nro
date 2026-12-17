// Kết thúc gõ chat từ ngoài khung chat (QA-P1-15, A-309, NT1-35): ở chế độ cảm ứng, gửi tin xong ô `chat-input` vẫn giữ
// focus (bàn phím ảo còn mở để gửi tiếp), và trong lúc đó phím di chuyển bị khoá (nguồn 'chat'). Chạm joystick hoặc nút
// nhảy thì `app/` gọi `endChatTyping()` TRƯỚC khi lần chạm ghi bit: bỏ focus ô nhập (hạ bàn phím ảo) → `onBlur` ghi
// `typing = false` → app/ phát `ui:keyboard-capture { chat, false }` → khoá được gỡ, tất cả đồng bộ, nên chính lần chạm
// đó điều khiển nhân vật. Khung chat vẫn mở rộng, chữ đang soạn giữ nguyên. Không gõ thì không làm gì (PC không đổi).
import { chatStore, type ChatStore } from '../../state/chat-store';

/** `typing` chỉ bật khi ô nhập của khung chat đang focus (chat-input-row.tsx), nên phần tử đang focus là ô đó. */
export function endChatTyping(store: ChatStore = chatStore, doc: Document = document): void {
  if (!store.getState().typing) return;
  const active = doc.activeElement;
  if (active instanceof HTMLElement && active !== doc.body) active.blur();
  store.getState().setTyping(false); // lưới an toàn khi `blur` không phát sự kiện (phần tử đã rời DOM)
}
