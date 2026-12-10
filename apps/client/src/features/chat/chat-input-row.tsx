// Hàng nhập của khung chat (C5.1, C8.3, NT1-35): ô `chat-input`, bộ đếm `chat-counter` (số code point sau chuẩn hoá,
// như server), nút `chat-send`. Phím trong ô do chính ô xử lý (`keyboard-controls` bỏ qua phần tử nhận chữ):
// Enter → gửi (bỏ qua khi bộ gõ đang ghép chữ và khi giữ phím), Esc → bỏ focus + thu gọn, không lan ra listener
// của document. Focus/blur ghi `typing` (app/ đổi thành `ui:keyboard-capture { source: 'chat' }`: nhân vật đứng yên
// khi gõ). Nút không nhận focus khi bấm chuột (A-274) nên bấm "Gửi" không làm ô mất focus.
import { CHAT_RAW_MAX_LEN } from '@dw/shared';
import type { ChangeEvent, KeyboardEvent, RefObject } from 'react';
import { vi } from '../../i18n/vi';
import { chatStore } from '../../state/chat-store';
import { useChatStore } from '../../state/hooks';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';
import { counterText, draftLength } from './chat-format';

export interface ChatInputRowProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onSubmit: () => void;
  onEscape: () => void;
}

/** `setDraft` của store xoá thông báo tĩnh khi sửa chữ; đếm ngược hạn mức thì tự hết hạn. */
function onDraftChange(e: ChangeEvent<HTMLInputElement>): void {
  chatStore.getState().setDraft(e.target.value);
}

const markTyping = (typing: boolean) => (): void => chatStore.getState().setTyping(typing);
/** keyCode của phím mà bộ gõ (IME) đang xử lý. */
const IME_PROCESS_KEY_CODE = 229;

export function ChatInputRow({ inputRef, onSubmit, onEscape }: ChatInputRowProps) {
  const draft = useChatStore((s) => s.draft);
  const maxLen = useChatStore((s) => s.limits.maxLen);
  const n = draftLength(draft);
  const over = n > maxLen;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      // Safari/WebKit phát `compositionend` trước keydown của Enter chốt chữ IME: keydown đó có isComposing=false nhưng
      // keyCode 229 (A-335).
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === IME_PROCESS_KEY_CODE) return;
      e.preventDefault();
      if (!e.repeat) onSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
    }
  };

  return (
    <div className="dw-chat-input-row">
      <input
        ref={inputRef}
        type="text"
        className="dw-chat-input"
        data-testid="chat-input"
        aria-label={vi.chat.input}
        placeholder={vi.chat.placeholder}
        maxLength={CHAT_RAW_MAX_LEN}
        enterKeyHint="send"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={onDraftChange}
        onKeyDown={onKeyDown}
        onFocus={markTyping(true)}
        onBlur={markTyping(false)}
      />
      <span
        className="dw-chat-counter"
        data-testid="chat-counter"
        data-value={String(n)}
        data-max={String(maxLen)}
        data-over={over ? 'true' : 'false'}
      >
        {counterText(n, maxLen)}
      </span>
      <button
        type="button"
        className="dw-chat-btn dw-chat-send"
        data-testid="chat-send"
        onMouseDown={keepFocusOnPointerDown}
        onClick={onSubmit}
      >
        {vi.chat.send}
      </button>
    </div>
  );
}
