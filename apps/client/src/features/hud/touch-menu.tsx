// Nút menu của chế độ cảm ứng (MASTER_SPEC Phần 18 "Nút mở giao diện", A-226): `btn-menu` 48×48 ngay trên `btn-jump`
// ở góc dưới phải, mở `touch-menu` một hàng phía trên nó với đúng ba nút cửa sổ GĐ1 (`hud-btn-character`,
// `hud-btn-world-map`, `hud-btn-settings`, cùng id với hàng nút desktop). Menu đóng khi chọn một mục, bấm lại
// `btn-menu`, nhấn Esc hoặc chạm ra ngoài. Chỉ render ở chế độ cảm ứng (`Hud` quyết định theo prop `touchMode`).
import { useEffect, useId, useRef, type RefObject } from 'react';
import { vi } from '../../i18n/vi';
import { hudStore, type HudWindow } from '../../state/hud-store';
import { useHudStore } from '../../state/hooks';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';
import { HUD_WINDOW_BUTTONS } from './hud-menu';

const MENU_LABEL: Readonly<Record<HudWindow, string>> = {
  'character-info': vi.hud.characterMenuItem,
  'world-map': vi.hud.worldMapMenuItem,
  settings: vi.hud.settingsMenuItem,
};

function setMenuOpen(open: boolean): void {
  hudStore.getState().setTouchMenuOpen(open);
}

function chooseWindow(target: HudWindow): void {
  const hud = hudStore.getState();
  hud.setTouchMenuOpen(false);
  if (hud.openWindow !== target) hud.toggleWindow(target);
}

/** Khi menu mở: Esc hoặc chạm ra ngoài cụm menu thì đóng. */
function useDismiss(open: boolean, root: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      const el = root.current;
      if (el !== null && e.target instanceof Node && !el.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open, root]);
}

export function TouchMenu() {
  const open = useHudStore((s) => s.touchMenuOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useDismiss(open, rootRef);

  // Rời chế độ cảm ứng (hoặc màn Game) khi menu đang mở: không để cờ mở treo lại cho lần sau.
  useEffect(() => () => setMenuOpen(false), []);

  return (
    <div ref={rootRef} className="dw-touch-menu-cluster">
      {open && (
        <div id={panelId} className="dw-touch-menu" role="group" aria-label={vi.hud.menu} data-testid="touch-menu">
          {HUD_WINDOW_BUTTONS.map(({ target, testId }) => (
            <button
              key={target}
              type="button"
              className="dw-hud-btn dw-touch-menu-item"
              data-testid={testId}
              onMouseDown={keepFocusOnPointerDown}
              onClick={() => chooseWindow(target)}
            >
              {MENU_LABEL[target]}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="dw-hud-icon-btn dw-btn-menu"
        data-testid="btn-menu"
        aria-label={vi.hud.menu}
        title={vi.hud.menu}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onMouseDown={keepFocusOnPointerDown}
        onClick={() => setMenuOpen(!open)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" />
        </svg>
      </button>
    </div>
  );
}
