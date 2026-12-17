// Màn Game (C3.1, MASTER_SPEC.md Phần 17): canvas Phaser (`game-host`), HUD, điều khiển cảm ứng, khung chat, toast thông
// báo, lớp phủ mất kết nối, cửa sổ Thông tin nhân vật / Bản đồ thế giới / Cài đặt, hộp thoại bị ngắt, lớp phủ trạng thái
// và lớp phủ xoay máy. Thứ tự lớp (z-index): host 0, cảm ứng 5, HUD 10, chat 12, toast 20, mất kết nối 40 (62 khi còn
// màn chờ), cửa sổ 50, màn chờ 60, bị ngắt 65, `game-error` 70, xoay máy 80. Phaser và socket chỉ nạp qua
// `useGameSession` (import động). Mọi `<button>` trong màn phát tiếng bấm `sfx_ui_click`, trừ phần tử có
// `data-sfx="off"` (A-225).
import { useEffect, useRef, type MouseEvent } from 'react';
import { endChatTyping } from '../features/chat/chat-focus';
import { ChatPanel } from '../features/chat/chat-panel';
import { CharacterInfoWindow } from '../features/hud/character-info-window';
import { Hud } from '../features/hud/hud';
import { SettingsWindow } from '../features/settings/settings-window';
import { KickedDialog } from '../features/system-notice/kicked-dialog';
import { ReconnectOverlay } from '../features/system-notice/reconnect-overlay';
import { SystemNoticeToasts } from '../features/system-notice/system-notice-toasts';
import { WorldMapWindow } from '../features/world-map/world-map-window';
import { gameEvents } from '../game/bridge/game-events';
import { TouchControls } from '../input/touch-controls/touch-controls';
import { useGestureGuards } from '../input/touch-controls/use-gesture-guards';
import { useTouchMode } from '../input/touch-controls/use-touch-mode';
import { logoutSession } from '../net/logout';
import { useHudStore } from '../state/hooks';
import { leaveToCharacterSelect, reenterGame } from './game-exit';
import './game-screen.css';
import { GameStatusOverlay } from './game-status-overlay';
import { RotateDeviceOverlay } from './rotate-device-overlay';
import { useGameSession } from './use-game-session';

const GAME_ACTIVE_CLASS = 'dw-game-active';

function preventContextMenu(e: MouseEvent): void {
  e.preventDefault();
}

function playClickSfx(e: MouseEvent): void {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const button = target.closest('button');
  if (button === null || button.closest('[data-sfx="off"]') !== null) return;
  gameEvents.emit('ui:sfx', { key: 'sfx_ui_click' });
}

export function GameScreen() {
  const rootRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const touchMode = useTouchMode();
  const openWindow = useHudStore((s) => s.openWindow);
  const kicked = useHudStore((s) => s.kicked);
  const worldShown = useHudStore((s) => s.worldShown);
  const session = useGameSession(hostRef);
  useGestureGuards(rootRef);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add(GAME_ACTIVE_CLASS);
    return () => html.classList.remove(GAME_ACTIVE_CLASS);
  }, []);

  return (
    <main
      ref={rootRef}
      className="dw-screen dw-game-screen"
      data-testid="game-screen"
      onContextMenu={preventContextMenu}
      onClickCapture={playClickSfx}
    >
      <div ref={hostRef} className="dw-game-host" data-testid="game-host" />
      <Hud touchMode={touchMode} />
      {/* Chạm joystick hoặc nút nhảy khi đang gõ chat: kết thúc gõ rồi điều khiển ngay (QA-P1-15). */}
      {touchMode && <TouchControls onControlStart={endChatTyping} />}
      <ChatPanel sender={session} touchMode={touchMode} />
      <SystemNoticeToasts />
      <ReconnectOverlay onRetry={session === null ? null : () => session.retryNow()} aboveLoading={!worldShown} />
      {openWindow === 'character-info' && <CharacterInfoWindow />}
      {openWindow === 'world-map' && <WorldMapWindow />}
      {openWindow === 'settings' && (
        <SettingsWindow onToCharacterSelect={leaveToCharacterSelect} onLogout={logoutSession} />
      )}
      {kicked !== null && <KickedDialog reason={kicked} onBack={leaveToCharacterSelect} onReenter={reenterGame} />}
      <GameStatusOverlay session={session} />
      <RotateDeviceOverlay touchMode={touchMode} />
    </main>
  );
}
