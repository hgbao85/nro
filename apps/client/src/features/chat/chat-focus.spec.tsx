// @vitest-environment jsdom
// `endChatTyping` (QA-P1-15, A-309, NT1-35): chế độ cảm ứng gửi xong vẫn giữ focus; chạm joystick hoặc nút nhảy thì app/
// gọi `endChatTyping()` → ô nhập mất focus, `typing` về false NGAY trong lời gọi (app/ đổi thành
// `ui:keyboard-capture { chat, false }` đồng bộ), khung chat vẫn mở rộng và giữ chữ đang soạn. Không gõ thì không làm gì.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatStore } from '../../state/chat-store';
import { endChatTyping } from './chat-focus';
import { ChatPanel } from './chat-panel';
import { enterGame, fakeSender, resetStores } from './testing/chat-fixtures';

const chat = () => chatStore.getState();
const input = () => screen.getByTestId<HTMLInputElement>('chat-input');
const flush = () => act(async () => undefined);

/** Ghi mọi lần `typing` đổi (như subscription của app/game-session-chat.ts). */
function recordTyping(): { changes: boolean[]; off: () => void } {
  const changes: boolean[] = [];
  const off = chatStore.subscribe((s, prev) => {
    if (s.typing !== prev.typing) changes.push(s.typing);
  });
  return { changes, off };
}

beforeEach(() => {
  vi.useFakeTimers();
  resetStores();
});

afterEach(() => {
  cleanup();
  resetStores();
  vi.useRealTimers();
});

describe('endChatTyping', () => {
  it('cảm ứng: gửi xong giữ focus; endChatTyping() bỏ focus, typing = false ngay, khung vẫn mở, giữ chữ đang soạn', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode />);
    enterGame();
    fireEvent.click(screen.getByTestId('chat-toggle'));
    fireEvent.change(input(), { target: { value: 'chào' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    await flush();
    expect(sender.sendChat).toHaveBeenCalledWith('chào');
    expect(document.activeElement).toBe(input()); // A-309: giữ bàn phím ảo để gửi tiếp
    expect(chat().typing).toBe(true);

    fireEvent.change(input(), { target: { value: 'đang soạn' } });
    const typing = recordTyping();
    act(() => endChatTyping());
    typing.off();
    expect(typing.changes).toEqual([false]); // đúng một lần, đồng bộ trong lời gọi
    expect(document.activeElement).not.toBe(input());
    expect(chat()).toMatchObject({ typing: false, expanded: true, draft: 'đang soạn' });
    expect(screen.getByTestId('chat').getAttribute('data-expanded')).toBe('true');
    expect(input().value).toBe('đang soạn');

    // Chạm lại ô nhập thì gõ tiếp như thường.
    act(() => input().focus());
    expect(chat().typing).toBe(true);
  });

  it('không gõ (PC, khung thu gọn hoặc mở mà ô nhập không focus) → không làm gì', () => {
    render(
      <>
        <button type="button" data-testid="other">
          khác
        </button>
        <ChatPanel sender={fakeSender()} touchMode={false} />
      </>,
    );
    enterGame();
    const other = screen.getByTestId('other');
    other.focus();
    const typing = recordTyping();
    act(() => endChatTyping());
    expect(document.activeElement).toBe(other);
    act(() => chat().expand()); // PC: nút "Chat" chỉ mở khung, không focus ô nhập (A-334)
    act(() => endChatTyping());
    typing.off();
    expect(document.activeElement).toBe(other);
    expect(typing.changes).toEqual([]);
    expect(chat()).toMatchObject({ typing: false, expanded: true });
  });

  it('typing còn bật mà ô nhập đã rời DOM (blur không phát) → vẫn về false', () => {
    act(() => chat().setTyping(true));
    endChatTyping();
    expect(chat().typing).toBe(false);
  });
});
