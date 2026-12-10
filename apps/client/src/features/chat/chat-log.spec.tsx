// @vitest-environment jsdom
// Nhật ký và xem nhanh của khung chat (C5.1, A-307): dòng gồm hai text node `chat-line-from` + `chat-line-text` với
// `data-channel`/`data-from-eid`/`data-mine`, tiền tố "Hệ thống:" ở kênh system, tự cuộn chỉ khi đang ở cuối; xem nhanh
// chỉ có tối đa 3 dòng kênh 'map' trong 8 s, không bắt chạm, đồng hồ dừng khi hết dòng.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import { chatStore } from '../../state/chat-store';
import { ChatLog } from './chat-log';
import { ChatPeek } from './chat-peek';
import { mapMessage, OTHER_EID, receive, resetStores, SELF_EID, systemMessage } from './testing/chat-fixtures';

beforeEach(() => {
  vi.useFakeTimers();
  resetStores();
});

afterEach(() => {
  cleanup();
  resetStores();
  vi.useRealTimers();
});

describe('ChatLog', () => {
  it('role log, aria-live polite; dòng map, của mình và hệ thống với đủ thuộc tính', () => {
    render(<ChatLog />);
    receive(
      mapMessage(OTHER_EID, 'Gió_Nam', 'chào cả làng'),
      mapMessage(SELF_EID, 'Mây_Bạc', 'chào'),
      systemMessage('Máy chủ bảo trì lúc 22:00'),
    );
    const log = screen.getByTestId('chat-log');
    expect(log.getAttribute('role')).toBe('log');
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(log.getAttribute('aria-label')).toBe(text.chat.log);
    const [other, mine, system] = screen.getAllByTestId('chat-line');
    expect(other?.getAttribute('data-channel')).toBe('map');
    expect(other?.getAttribute('data-from-eid')).toBe(String(OTHER_EID));
    expect(other?.getAttribute('data-mine')).toBe('false');
    expect(mine?.getAttribute('data-mine')).toBe('true');
    expect(mine?.classList.contains('dw-chat-line-mine')).toBe(true);
    expect(system?.getAttribute('data-channel')).toBe('system');
    expect(system?.hasAttribute('data-from-eid')).toBe(false);
    expect(screen.getAllByTestId('chat-line-from').map((el) => el.textContent)).toEqual([
      'Gió_Nam:',
      'Mây_Bạc:',
      'Hệ thống:',
    ]);
    expect(screen.getAllByTestId('chat-line-text').map((el) => el.textContent)).toEqual([
      'chào cả làng',
      'chào',
      'Máy chủ bảo trì lúc 22:00',
    ]);
  });

  it('kênh lạ hiển thị như kênh hệ thống, không có tên người gửi', () => {
    render(<ChatLog />);
    receive({ channel: 'world' as 'map', from: { eid: OTHER_EID, name: 'Gió_Nam' }, text: 'kênh mới', ts: 1 });
    expect(screen.getByTestId('chat-line').getAttribute('data-channel')).toBe('system');
    expect(screen.getByTestId('chat-line-from').textContent).toBe(text.chat.system);
  });

  it('tự cuộn xuống dòng mới chỉ khi đang ở cuối', () => {
    render(<ChatLog />);
    const log = screen.getByTestId('chat-log');
    let top = 0;
    Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 1_000 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 100 });
    Object.defineProperty(log, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (v: number) => {
        top = v;
      },
    });
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'tin 1'));
    expect(top).toBe(1_000);
    top = 300; // người chơi kéo lên đọc tin cũ
    fireEvent.scroll(log);
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'tin 2'));
    expect(top).toBe(300);
    top = 898; // về lại cuối (lệch subpixel)
    fireEvent.scroll(log);
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'tin 3'));
    expect(top).toBe(1_000);
  });
});

describe('ChatPeek', () => {
  it('chỉ dòng kênh map, tối đa 3 dòng mới nhất, chữ thuần', () => {
    render(<ChatPeek />);
    expect(screen.queryByTestId('chat-peek')).toBeNull();
    receive(systemMessage('Bảo trì lúc 22:00'));
    expect(screen.queryByTestId('chat-peek')).toBeNull();
    receive(...[1, 2, 3, 4].map((n) => mapMessage(OTHER_EID, 'Gió_Nam', `tin ${n}`)));
    const lines = screen.getAllByTestId('chat-peek-line');
    expect(lines.map((el) => el.textContent)).toEqual(['Gió_Nam: tin 2', 'Gió_Nam: tin 3', 'Gió_Nam: tin 4']);
    expect(screen.getByTestId('chat-peek').className).toContain('dw-chat-peek');
  });

  it('dòng ẩn sau 8 s; hết dòng thì đồng hồ dừng', () => {
    render(<ChatPeek />);
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'tin cũ'));
    act(() => vi.advanceTimersByTime(4_000));
    receive(mapMessage(OTHER_EID, 'Gió_Nam', 'tin mới'));
    expect(screen.getAllByTestId('chat-peek-line')).toHaveLength(2);
    act(() => vi.advanceTimersByTime(4_000));
    expect(screen.getAllByTestId('chat-peek-line').map((el) => el.textContent)).toEqual(['Gió_Nam: tin mới']);
    act(() => vi.advanceTimersByTime(4_000));
    expect(screen.queryByTestId('chat-peek')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(chatStore.getState().lines).toHaveLength(2); // nhật ký vẫn giữ
  });
});
