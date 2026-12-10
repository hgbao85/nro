// @vitest-environment jsdom
// Khung chat (P1-45, C5, NT1-32, NT1-35, TC-P1-CHAT-05, -08, -09): thu gọn mặc định, Enter mở + focus qua
// `requestInput`, Enter gửi (PC: trả điều khiển về nhân vật), Esc bỏ focus + thu gọn, nút thu/mở, tin mới, chữ chèn
// HTML hiển thị dạng chữ, tối đa 100 dòng, bộ đếm, thông báo, chế độ cảm ứng (mở + focus đồng bộ, giữ focus sau khi
// gửi). Nhật ký và xem nhanh: chat-log.spec.tsx.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import { chatStore } from '../../state/chat-store';
import { ChatPanel } from './chat-panel';
import {
  enterGame,
  fakeSender,
  mapMessage,
  OTHER_EID,
  receive,
  resetStores,
  SELF_EID,
  systemMessage,
} from './testing/chat-fixtures';

const chat = () => chatStore.getState();
const byId = (id: string) => screen.getByTestId(id);
const input = () => screen.getByTestId<HTMLInputElement>('chat-input');
const flush = () => act(async () => undefined);

function typeDraft(value: string): void {
  fireEvent.change(input(), { target: { value } });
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

describe('ChatPanel: thu gọn, mở, focus', () => {
  it('ẩn tới lần hiện thế giới đầu tiên; mặc định thu gọn, chỉ có nút "Chat"', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    expect(screen.queryByTestId('chat')).toBeNull();
    enterGame();
    expect(byId('chat').getAttribute('data-expanded')).toBe('false');
    expect(byId('chat').getAttribute('data-touch-mode')).toBe('false');
    expect(byId('chat-toggle').getAttribute('aria-expanded')).toBe('false');
    expect(byId('chat-toggle').textContent).toBe(text.chat.toggle);
    expect(screen.queryByTestId('chat-input')).toBeNull();
    expect(screen.queryByTestId('chat-log')).toBeNull();
    expect(screen.queryByTestId('chat-unread')).toBeNull();
  });

  it('Enter ở màn chơi (requestInput) mở khung và focus ô nhập; focus/blur ghi typing', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    expect(byId('chat').getAttribute('data-expanded')).toBe('true');
    expect(document.activeElement).toBe(input());
    expect(chat().typing).toBe(true);
    for (const id of ['chat-log', 'chat-counter', 'chat-send', 'chat-notice']) expect(byId(id)).toBeTruthy();
    expect(input().maxLength).toBe(400);
    expect(input().getAttribute('enterkeyhint')).toBe('send');
    expect(input().getAttribute('autocomplete')).toBe('off');
    expect(input().getAttribute('spellcheck')).toBe('false');
    expect(byId('chat-notice').getAttribute('role')).toBe('status');
    act(() => input().blur());
    expect(chat().typing).toBe(false);
    // Enter lần nữa khi khung đang mở: chỉ focus lại.
    act(() => chat().requestInput());
    expect(document.activeElement).toBe(input());
  });

  it('nút chat-toggle mở/thu gọn, không lấy focus khi bấm chuột', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    expect(fireEvent.mouseDown(byId('chat-toggle'))).toBe(false); // preventDefault (A-274)
    fireEvent.click(byId('chat-toggle'));
    expect(chat().expanded).toBe(true);
    expect(byId('chat-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(byId('chat-toggle').getAttribute('title')).toBe(text.chat.toggleClose);
    expect(document.activeElement).not.toBe(input()); // PC: mở bằng nút không chiếm phím di chuyển
    act(() => input().focus());
    fireEvent.click(byId('chat-toggle'));
    expect(chat().expanded).toBe(false);
    expect(chat().typing).toBe(false);
    expect(screen.queryByTestId('chat-input')).toBeNull();
  });

  it('Esc trong ô nhập: bỏ focus + thu gọn, không lan tới listener của document', () => {
    const onDocKey = vi.fn();
    document.addEventListener('keydown', onDocKey);
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('đang gõ dở');
    fireEvent.keyDown(input(), { key: 'Escape', code: 'Escape' });
    document.removeEventListener('keydown', onDocKey);
    expect(onDocKey).not.toHaveBeenCalled();
    expect(chat().expanded).toBe(false);
    expect(chat().typing).toBe(false);
    expect(chat().draft).toBe('đang gõ dở'); // chữ giữ lại cho lần mở sau
  });

  it('tin mới của người khác khi thu gọn: huy hiệu chat-unread; tin hệ thống và tin của mình không tính', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    receive(systemMessage('Bảo trì lúc 22:00'), mapMessage(SELF_EID, 'Mây_Bạc', 'của mình'));
    expect(screen.queryByTestId('chat-unread')).toBeNull();
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'chào'), mapMessage(OTHER_EID, 'Gió_Nam', 'có ai không'));
    expect(byId('chat-unread').getAttribute('data-value')).toBe('2');
    expect(byId('chat-unread').textContent).toBe('2');
    expect(byId('chat-toggle').textContent).toContain('2 tin mới');
    fireEvent.click(byId('chat-toggle'));
    expect(screen.queryByTestId('chat-unread')).toBeNull();
  });
});

describe('ChatPanel: gửi', () => {
  it('Enter gửi chữ đã chuẩn hoá rồi blur (PC); tin của mình chỉ hiện khi chat:message về', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('  xin   chào  ');
    fireEvent.keyDown(input(), { key: 'Enter', code: 'Enter' });
    await flush();
    expect(sender.sendChat).toHaveBeenCalledTimes(1);
    expect(sender.sendChat).toHaveBeenCalledWith('xin chào');
    expect(document.activeElement).not.toBe(input());
    expect(chat().typing).toBe(false);
    expect(input().value).toBe('');
    expect(screen.queryAllByTestId('chat-line')).toHaveLength(0);
    receive(mapMessage(SELF_EID, 'Mây_Bạc', 'xin chào'));
    expect(screen.getAllByTestId('chat-line')).toHaveLength(1);
    expect(byId('chat-line').getAttribute('data-mine')).toBe('true');
  });

  it('Enter khi bộ gõ đang ghép chữ hoặc giữ phím không gửi', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('chào');
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 }); // thứ tự của WebKit: compositionend đã chạy trước
    fireEvent.keyDown(input(), { key: 'Enter', repeat: true });
    await flush();
    expect(sender.sendChat).not.toHaveBeenCalled();
  });

  it('nút chat-send gửi và không lấy focus khỏi ô nhập', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('chào');
    expect(fireEvent.mouseDown(byId('chat-send'))).toBe(false);
    fireEvent.click(byId('chat-send'));
    await flush();
    expect(sender.sendChat).toHaveBeenCalledWith('chào');
  });

  it('chưa active → "Đang kết nối…", giữ chữ, không gửi; sửa chữ thì thông báo mất', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame('reconnecting');
    act(() => chat().requestInput());
    typeDraft('chào');
    fireEvent.keyDown(input(), { key: 'Enter' });
    await flush();
    expect(sender.sendChat).not.toHaveBeenCalled();
    expect(byId('chat-notice').textContent).toBe(text.chat.notice.OFFLINE);
    expect(byId('chat-notice').getAttribute('data-code')).toBe('OFFLINE');
    expect(input().value).toBe('chào');
    typeDraft('chào bạn');
    expect(byId('chat-notice').textContent).toBe('');
    expect(byId('chat-notice').hasAttribute('data-code')).toBe(false);
  });

  it('ack quá hạn → "Không gửi được, thử lại.", giữ chữ, không tự gửi lại', async () => {
    const sender = fakeSender({ ok: false, code: 'TIMEOUT' });
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('chào');
    fireEvent.keyDown(input(), { key: 'Enter' });
    await flush();
    act(() => vi.advanceTimersByTime(30_000));
    expect(sender.sendChat).toHaveBeenCalledTimes(1);
    expect(byId('chat-notice').textContent).toBe('Không gửi được, thử lại.');
    expect(input().value).toBe('chào');
  });

  it('bộ đếm: số code point sau chuẩn hoá / giới hạn, data-over khi vượt; quá dài → thông báo khi Enter', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode={false} />);
    enterGame();
    act(() => chat().requestInput());
    typeDraft('  a  b 😀 ');
    const counter = byId('chat-counter');
    expect(counter.textContent).toBe('5/200');
    expect(counter.getAttribute('data-value')).toBe('5');
    expect(counter.getAttribute('data-max')).toBe('200');
    expect(counter.getAttribute('data-over')).toBe('false');
    typeDraft('x'.repeat(201));
    expect(counter.getAttribute('data-over')).toBe('true');
    fireEvent.keyDown(input(), { key: 'Enter' });
    await flush();
    expect(sender.sendChat).not.toHaveBeenCalled();
    expect(byId('chat-notice').textContent).toBe('Tin nhắn dài quá 200 ký tự.');
    expect(document.activeElement).toBe(input());
    // Giới hạn lấy từ session:welcome.limits
    act(() => chat().setLimits({ chatMaxLen: 300, chatRateCount: 5, chatRateWindowMs: 10_000, inputMaxPerSec: 30 }));
    expect(counter.textContent).toBe('201/300');
    expect(counter.getAttribute('data-over')).toBe('false');
  });
});

describe('ChatPanel: chế độ cảm ứng', () => {
  it('chạm nút mở → khung dựng và ô nhập được focus ngay trong thao tác; gửi xong giữ focus', async () => {
    const sender = fakeSender();
    render(<ChatPanel sender={sender} touchMode />);
    enterGame();
    expect(byId('chat').getAttribute('data-touch-mode')).toBe('true');
    fireEvent.click(byId('chat-toggle'));
    expect(byId('chat').getAttribute('data-expanded')).toBe('true');
    expect(document.activeElement).toBe(input());
    typeDraft('chào');
    fireEvent.keyDown(input(), { key: 'Enter' });
    await flush();
    expect(sender.sendChat).toHaveBeenCalledWith('chào');
    expect(document.activeElement).toBe(input());
    expect(chat().typing).toBe(true);
    // Nút tròn vẫn là chat-toggle duy nhất; chạm lại thì thu gọn.
    expect(screen.getAllByTestId('chat-toggle')).toHaveLength(1);
    fireEvent.click(byId('chat-toggle'));
    expect(chat().expanded).toBe(false);
    expect(chat().typing).toBe(false);
  });
});

describe('ChatPanel: nội dung tin', () => {
  it('thu gọn: xem nhanh chỉ có dòng kênh map; mở rộng thì xem nhanh ẩn, nhật ký có đủ', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    receive(systemMessage('Bảo trì lúc 22:00'), mapMessage(OTHER_EID, 'Gió_Nam', 'chào'));
    expect(screen.getAllByTestId('chat-peek-line').map((el) => el.textContent)).toEqual(['Gió_Nam: chào']);
    act(() => chat().expand());
    expect(screen.queryByTestId('chat-peek')).toBeNull();
    expect(screen.getAllByTestId('chat-line')).toHaveLength(2);
  });

  it('chữ chèn HTML hiển thị nguyên văn dạng chữ, không tạo phần tử (TC-P1-CHAT-05)', () => {
    const { container } = render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    const payloads = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '[x](javascript:alert(1)) **b**'];
    receive(...payloads.map((t) => mapMessage(OTHER_EID, '<b>Gió</b>', t)));
    // Xem nhanh (thu gọn) rồi nhật ký (mở rộng)
    expect(container.querySelector('img, script, b, a, strong')).toBeNull();
    act(() => chat().expand());
    const lines = screen.getAllByTestId('chat-line-text').map((el) => el.textContent);
    expect(lines).toEqual(payloads);
    expect(screen.getAllByTestId('chat-line-from')[0]?.textContent).toBe('<b>Gió</b>:');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('img, script, b, a, strong')).toBeNull();
  });

  it('101 tin → nhật ký giữ 100 dòng mới nhất (A-93)', () => {
    render(<ChatPanel sender={fakeSender()} touchMode={false} />);
    enterGame();
    act(() => chat().expand());
    receive(...Array.from({ length: 101 }, (_, i) => mapMessage(OTHER_EID, 'Gió_Nam', `tin ${i + 1}`)));
    const lines = screen.getAllByTestId('chat-line-text');
    expect(lines).toHaveLength(100);
    expect(lines[0]?.textContent).toBe('tin 2');
    expect(lines[99]?.textContent).toBe('tin 101');
  });
});
