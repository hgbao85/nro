// Lớp phủ "xoay ngang thiết bị" (A-228): chỉ ở chế độ cảm ứng khi màn hình dọc; trong lúc hiện, điều khiển cảm ứng
// được nhả và khoá (`inputState.suppress('rotate')`). Xoay lại thì lớp phủ tự ẩn, không tải lại trang.
import { useEffect, useSyncExternalStore } from 'react';
import { vi } from '../i18n/vi';
import { inputState } from '../input/input-state';

const PORTRAIT_QUERY = '(orientation: portrait)';

function portraitQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(PORTRAIT_QUERY) : null;
}

function subscribePortrait(onChange: () => void): () => void {
  const query = portraitQuery();
  query?.addEventListener('change', onChange);
  window.addEventListener('resize', onChange);
  return () => {
    query?.removeEventListener('change', onChange);
    window.removeEventListener('resize', onChange);
  };
}

const readPortrait = (): boolean => portraitQuery()?.matches === true;

export function RotateDeviceOverlay({ touchMode }: { touchMode: boolean }) {
  const portrait = useSyncExternalStore(subscribePortrait, readPortrait);
  const visible = touchMode && portrait;

  useEffect(() => {
    if (!visible) return undefined;
    inputState.suppress('rotate', true);
    inputState.release('touch');
    return () => inputState.suppress('rotate', false);
  }, [visible]);

  if (!visible) return null;
  return (
    <div
      className="dw-rotate-overlay"
      data-testid="rotate-device-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="dw-rotate-title"
      aria-describedby="dw-rotate-body"
    >
      <svg className="dw-rotate-icon" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false">
        <rect x="20" y="8" width="24" height="40" rx="3" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M12 52 a20 20 0 0 0 40 0" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M48 46 l4 6 l6 -4" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <h2 id="dw-rotate-title" className="dw-panel-title">
        {vi.rotate.title}
      </h2>
      <p id="dw-rotate-body">{vi.rotate.body}</p>
    </div>
  );
}
