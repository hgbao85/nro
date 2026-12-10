// Khung chat của màn Game (P1-45, MASTER_SPEC Phần 17 dòng 13, C5, A-307..A-309, NT1-32, NT1-35). `app/` dựng và
// truyền `sender` (null khi chưa có phiên) cùng chế độ cảm ứng (features/ không import input/).
// - Thu gọn (mặc định mỗi lần vào màn Game): nút `chat-toggle` "Chat" + huy hiệu `chat-unread`, kèm xem nhanh.
// - Mở rộng: `chat-log`, hàng nhập (`chat-input`, `chat-counter`, `chat-send`), `chat-notice`.
// - PC: góc dưới trái; nút ở đầu khung khi mở rộng. Cảm ứng: nút tròn 48×48 bên trái `btn-jump`, xem nhanh và khung
//   mở rộng neo dưới HUD góc trên trái; chạm nút mở → `flushSync` rồi focus ô nhập ngay trong thao tác chạm (bàn phím
//   ảo chỉ mở khi focus đồng bộ trong cử chỉ), gửi xong giữ focus.
// - Enter ở màn chơi → `chatStore.requestInput()` (app/) → `focusNonce` tăng → focus ô nhập.
// Ẩn tới lần hiện thế giới đầu tiên, như HUD. Mọi nút dùng `keepFocusOnPointerDown` (A-274).
import { useEffect, useId, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import type { ChatSender } from '../../net/game-socket-types';
import { chatStore } from '../../state/chat-store';
import { hudStore } from '../../state/hud-store';
import { useChatStore, useHudStore } from '../../state/hooks';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';
import { unreadBadgeText } from './chat-format';
import { submitChat } from './chat-controller';
import { ChatInputRow } from './chat-input-row';
import { ChatLog } from './chat-log';
import { ChatNoticeLine } from './chat-notice';
import { ChatPeek } from './chat-peek';
import './chat.css';

export interface ChatPanelProps {
  sender: ChatSender | null;
  touchMode: boolean;
}

/** Focus ô nhập mỗi khi `focusNonce` đổi sau lần gắn đầu (giá trị lúc gắn không tính). */
function useFocusRequests(nonce: number, input: RefObject<HTMLInputElement | null>): void {
  const seen = useRef(nonce);
  useEffect(() => {
    if (seen.current === nonce) return;
    seen.current = nonce;
    input.current?.focus();
  }, [nonce, input]);
}

interface ChatToggleProps {
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}

function ChatToggle({ expanded, controls, onToggle }: ChatToggleProps) {
  const unread = useChatStore((s) => s.unread);
  const hint = expanded ? vi.chat.toggleClose : vi.chat.toggleOpen;
  return (
    <button
      type="button"
      className="dw-chat-btn dw-chat-toggle"
      data-testid="chat-toggle"
      title={hint}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      onMouseDown={keepFocusOnPointerDown}
      onClick={onToggle}
    >
      {vi.chat.toggle}
      {unread > 0 && (
        <>
          <span className="dw-chat-unread" data-testid="chat-unread" data-value={String(unread)} aria-hidden="true">
            {unreadBadgeText(unread)}
          </span>
          <span className="dw-visually-hidden">{format(vi.chat.unread, { n: unread })}</span>
        </>
      )}
    </button>
  );
}

export function ChatPanel({ sender, touchMode }: ChatPanelProps) {
  const worldShown = useHudStore((s) => s.worldShown);
  const expanded = useChatStore((s) => s.expanded);
  const focusNonce = useChatStore((s) => s.focusNonce);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelId = useId();
  useFocusRequests(focusNonce, inputRef);

  if (!worldShown) return null;

  const blur = () => inputRef.current?.blur();
  const submit = () => {
    void submitChat({
      chat: chatStore,
      sender,
      connection: () => hudStore.getState().connection,
      now: () => performance.now(),
      keepFocus: touchMode,
      blur,
    });
  };
  const collapse = () => {
    blur();
    chatStore.getState().collapse();
  };
  const onToggle = () => {
    const chat = chatStore.getState();
    if (chat.expanded) collapse();
    else if (!touchMode) chat.expand();
    else {
      // Bàn phím ảo chỉ mở khi focus đồng bộ trong thao tác chạm: dựng ô nhập ngay rồi focus.
      flushSync(() => chat.expand());
      inputRef.current?.focus();
    }
  };

  const toggle = <ChatToggle expanded={expanded} controls={panelId} onToggle={onToggle} />;
  const panel = expanded && (
    <div id={panelId} className="dw-chat-panel">
      {!touchMode && <div className="dw-chat-head">{toggle}</div>}
      <ChatLog />
      <ChatInputRow inputRef={inputRef} onSubmit={submit} onEscape={collapse} />
      <ChatNoticeLine />
    </div>
  );

  return (
    <div
      className={`dw-chat ${touchMode ? 'dw-chat-touch' : 'dw-chat-pc'}${expanded ? ' dw-chat-expanded' : ''}`}
      data-testid="chat"
      data-expanded={expanded ? 'true' : 'false'}
      data-touch-mode={touchMode ? 'true' : 'false'}
    >
      {!expanded && <ChatPeek />}
      {panel}
      {(touchMode || !expanded) && toggle}
    </div>
  );
}
