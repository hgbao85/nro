// Hàng nút cửa sổ của HUD trên desktop (MASTER_SPEC Phần 17 dòng 10, 12 và "Cài đặt"): Nhân vật (C), Bản đồ (M),
// Cài đặt (O). Bấm lại nút của cửa sổ đang mở thì đóng (giống phím tắt); `aria-pressed` cho biết cửa sổ đang mở. Ở chế
// độ cảm ứng hàng này không render; ba nút cùng id nằm trong `touch-menu` (A-226). Bấm chuột không đưa focus vào nút
// (A-274).
import { vi } from '../../i18n/vi';
import { hudStore, type HudWindow } from '../../state/hud-store';
import { useHudStore } from '../../state/hooks';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';

export interface HudWindowButton {
  readonly target: HudWindow;
  readonly testId: string;
}

/** Các cửa sổ GĐ1 theo thứ tự hiển thị; `testId` dùng chung cho desktop và `touch-menu`. */
export const HUD_WINDOW_BUTTONS: readonly HudWindowButton[] = [
  { target: 'character-info', testId: 'hud-btn-character' },
  { target: 'world-map', testId: 'hud-btn-world-map' },
  { target: 'settings', testId: 'hud-btn-settings' },
];

const DESKTOP_LABEL: Readonly<Record<HudWindow, string>> = {
  'character-info': vi.hud.characterButton,
  'world-map': vi.hud.worldMapButton,
  settings: vi.hud.settingsButton,
};

export function HudMenu() {
  const openWindow = useHudStore((s) => s.openWindow);
  return (
    <>
      {HUD_WINDOW_BUTTONS.map(({ target, testId }) => (
        <button
          key={target}
          type="button"
          className="dw-hud-btn"
          data-testid={testId}
          aria-pressed={openWindow === target}
          onMouseDown={keepFocusOnPointerDown}
          onClick={() => hudStore.getState().toggleWindow(target)}
        >
          {DESKTOP_LABEL[target]}
        </button>
      ))}
    </>
  );
}
