// Vòng đời một phiên chơi trong màn Game (C3.2): nạp chunk Phaser và chunk socket bằng import động (AR-22), dựng
// game vào `host`, gắn bàn phím/khung nhìn/vòng đời trang, rồi mới kết nối (game đăng ký nghe event trước `connect()`).
// Một effect, an toàn với StrictMode (cờ `cancelled`): lần chạy bị huỷ giữa chừng tự gỡ phần đã dựng. Rời màn thì xoá
// state của màn Game (HUD, toast, chat: mỗi lần vào màn Game khung chat thu gọn và trống, A-307).
import { useEffect, useState, type RefObject } from 'react';
import { gameEvents } from '../game/bridge/game-events';
import type { GameHandle } from '../game/game-types';
import { inputState } from '../input/input-state';
import { installKeyboardControls } from '../input/keyboard-controls';
import { setActiveGameConnection } from '../net/game-connection-registry';
import { characterStore } from '../state/character-store';
import { chatStore } from '../state/chat-store';
import { hudStore } from '../state/hud-store';
import { showScreen } from '../state/screen-store';
import { systemNoticeStore } from '../state/system-notice-store';
import type { GameSession, GameSessionView } from './game-session';
import { runKeyCommand } from './key-commands';
import { readViewport, watchViewport } from './viewport-watch';

export function useGameSession(host: RefObject<HTMLDivElement | null>): GameSessionView | null {
  const [view, setView] = useState<GameSessionView | null>(null);

  useEffect(() => {
    const characterId = characterStore.getState().selectedId;
    if (characterId === null) {
      showScreen('character-select');
      return undefined;
    }
    let cancelled = false;
    let session: GameSession | null = null;
    let handle: GameHandle | null = null;
    const detach: Array<() => void> = [];

    const start = async (): Promise<void> => {
      let modules: [typeof import('../game'), typeof import('./game-session')];
      try {
        modules = await Promise.all([import('../game'), import('./game-session')]);
      } catch {
        if (!cancelled) hudStore.getState().setFatal({ kind: 'chunk' }); // mất mạng giữa chừng, bản đã bị thay
        return;
      }
      const el = host.current;
      if (cancelled || el === null) return;
      const [game, sessionModule] = modules;
      const created = sessionModule.createGameSession({ characterId });
      session = created;
      // Khung dùng để dựng game; watchViewport so với chính khung này nên đổi cỡ/xoay máy trong lúc Phaser khởi động
      // vẫn được báo cho game ngay khi gắn (A-228).
      const bootViewport = readViewport(el);
      let started: GameHandle;
      try {
        started = await game.startGame(el, created.gameDeps(bootViewport));
      } catch (err) {
        console.error('[game] không khởi động được', err);
        created.dispose();
        if (!cancelled) hudStore.getState().setFatal({ kind: 'chunk' });
        return;
      }
      if (cancelled) {
        started.destroy();
        return;
      }
      handle = started;
      detach.push(
        installKeyboardControls({ win: window, doc: document, input: inputState, onCommand: (c) => runKeyCommand(c) }),
        watchViewport(el, (v) => gameEvents.emit('ui:viewport', v), bootViewport),
        created.attachPageLifecycle(window),
      );
      setActiveGameConnection(created);
      setView(created);
      created.connect();
    };
    void start();

    return () => {
      cancelled = true;
      session?.dispose();
      for (const off of detach.reverse()) off();
      handle?.destroy();
      inputState.reset();
      hudStore.getState().reset();
      systemNoticeStore.getState().reset();
      chatStore.getState().reset();
      setActiveGameConnection(null);
    };
  }, [host]);

  return view;
}
