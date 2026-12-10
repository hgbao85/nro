// Phím lệnh của màn Game (NT1-35, A-308): C/M/O bật tắt cửa sổ; Enter mở ô chat (không khi đang mở cửa sổ), đóng menu
// cảm ứng; Esc đóng cửa sổ → menu cảm ứng → thu gọn chat; mọi lệnh bị bỏ khi có `game-error` hoặc `kicked-dialog`.
import { beforeEach, describe, expect, it } from 'vitest';
import type { KeyCommand } from '../input/keyboard-controls';
import { createChatStore, type ChatStore } from '../state/chat-store';
import { createHudStore, type HudStore } from '../state/hud-store';
import { runKeyCommand } from './key-commands';

let hud: HudStore;
let chat: ChatStore;
const run = (c: KeyCommand) => runKeyCommand(c, { hud, chat });

beforeEach(() => {
  hud = createHudStore();
  chat = createChatStore();
});

describe('runKeyCommand', () => {
  it.each<[KeyCommand, 'character-info' | 'world-map' | 'settings']>([
    ['toggle-character-info', 'character-info'],
    ['toggle-world-map', 'world-map'],
    ['toggle-settings', 'settings'],
  ])('%s bật rồi tắt cửa sổ %s', (command, target) => {
    run(command);
    expect(hud.getState().openWindow).toBe(target);
    run(command);
    expect(hud.getState().openWindow).toBeNull();
  });

  it('chat: mở rộng khung chat, xin focus ô nhập, đóng menu cảm ứng', () => {
    hud.getState().setTouchMenuOpen(true);
    run('chat');
    expect(chat.getState()).toMatchObject({ expanded: true, focusNonce: 1 });
    expect(hud.getState().touchMenuOpen).toBe(false);
  });

  it('chat bị bỏ khi đang mở cửa sổ', () => {
    hud.getState().openHudWindow('settings');
    run('chat');
    expect(chat.getState()).toMatchObject({ expanded: false, focusNonce: 0 });
  });

  it('close-window: cửa sổ trước, rồi menu cảm ứng, rồi thu gọn chat', () => {
    hud.getState().openHudWindow('world-map');
    hud.getState().setTouchMenuOpen(true);
    chat.getState().expand();
    run('close-window');
    expect(hud.getState()).toMatchObject({ openWindow: null, touchMenuOpen: true });
    expect(chat.getState().expanded).toBe(true);
    run('close-window');
    expect(hud.getState().touchMenuOpen).toBe(false);
    expect(chat.getState().expanded).toBe(true);
    run('close-window');
    expect(chat.getState().expanded).toBe(false);
    run('close-window'); // không còn gì để đóng: vô hại
    expect(chat.getState().expanded).toBe(false);
  });

  it.each(['settings', 'character-info', 'world-map'] as const)(
    'close-window khi đang mở %s mà socket đã đóng → khung game-error `closed` rồi đóng cửa sổ (chỉ xét socket, A-348)',
    (window) => {
      hud.getState().openHudWindow(window);
      hud.getState().setConnection('closed', 0, 1_000);
      run('close-window');
      expect(hud.getState()).toMatchObject({ openWindow: null, fatal: { kind: 'closed' } });
    },
  );

  it.each<KeyCommand>(['toggle-settings', 'toggle-character-info', 'toggle-world-map'])(
    '%s khi đang mở Cài đặt mà socket đã đóng (Đăng xuất lỗi) → khung game-error `closed`, đóng cửa sổ, không đổi cửa sổ',
    (command) => {
      hud.getState().openHudWindow('settings');
      hud.getState().setConnection('closed', 0, 1_000);
      run(command);
      expect(hud.getState()).toMatchObject({ openWindow: null, fatal: { kind: 'closed' } });
    },
  );

  it('socket đã đóng mà không có cửa sổ nào: C/M/O vẫn mở cửa sổ, Enter vẫn mở chat (không bật khung lỗi)', () => {
    hud.getState().setConnection('closed', 0, 1_000);
    run('chat');
    expect(chat.getState().expanded).toBe(true);
    run('toggle-world-map');
    expect(hud.getState()).toMatchObject({ openWindow: 'world-map', fatal: null });
  });

  it('close-window khi còn kết nối không bật khung lỗi', () => {
    hud.getState().openHudWindow('settings');
    hud.getState().setConnection('active', 0, 1_000);
    run('close-window');
    expect(hud.getState()).toMatchObject({ openWindow: null, fatal: null });
  });

  it.each<[string, (h: HudStore) => void]>([
    ['game-error', (h) => h.getState().setFatal({ kind: 'server' })],
    ['kicked-dialog', (h) => h.getState().setKicked('KICKED_IDLE')],
  ])('đang có %s → mọi lệnh bị bỏ', (_name, block) => {
    block(hud);
    hud.getState().setTouchMenuOpen(true);
    chat.getState().expand();
    for (const c of ['toggle-character-info', 'toggle-world-map', 'toggle-settings', 'chat'] as const) run(c);
    run('close-window');
    expect(hud.getState()).toMatchObject({ openWindow: null, touchMenuOpen: true });
    expect(chat.getState()).toMatchObject({ expanded: true, focusNonce: 0 });
  });
});
