// Màn Game (C3.1, MASTER_SPEC.md Phần 17): canvas Phaser (`game-host`), HUD, điều khiển cảm ứng, toast thông báo, cửa
// sổ Thông tin nhân vật / Bản đồ thế giới, lớp phủ trạng thái và lớp phủ xoay máy. Phaser và socket chỉ nạp qua
// `useGameSession` (import động). Mọi `<button>` trong màn phát tiếng bấm `sfx_ui_click`, trừ phần tử có
// `data-sfx="off"` (A-225).
import { useEffect, useRef, type MouseEvent } from 'react';
import { CharacterInfoWindow } from '../features/hud/character-info-window';
import { Hud } from '../features/hud/hud';
import { SystemNoticeToasts } from '../features/system-notice/system-notice-toasts';
import { WorldMapWindow } from '../features/world-map/world-map-window';
import { gameEvents } from '../game/bridge/game-events';
import { TouchControls } from '../input/touch-controls/touch-controls';
import { useGestureGuards } from '../input/touch-controls/use-gesture-guards';
import { useTouchMode } from '../input/touch-controls/use-touch-mode';
import { useHudStore } from '../state/hooks';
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
      {touchMode && <TouchControls />}
      <SystemNoticeToasts />
      {openWindow === 'character-info' && <CharacterInfoWindow />}
      {openWindow === 'world-map' && <WorldMapWindow />}
      <GameStatusOverlay session={session} />
      <RotateDeviceOverlay touchMode={touchMode} />
    </main>
  );
}
