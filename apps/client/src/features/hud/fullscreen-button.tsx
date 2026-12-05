// Nút toàn màn hình của chế độ cảm ứng (MASTER_SPEC Phần 18, A-92, A-226): chỉ render khi trình duyệt hỗ trợ
// (`document.fullscreenEnabled === true`; Safari trên iPhone không có) để không thành nút giả (D-07). Bấm khi chưa
// toàn màn hình → `requestFullscreen({ navigationUI: 'hide' })` rồi thử khoá màn hình ngang (không được thì thôi);
// bấm khi đang toàn màn hình → thoát.
import { useSyncExternalStore } from 'react';
import { vi } from '../../i18n/vi';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';

interface OrientationLock {
  lock(orientation: 'landscape'): Promise<void>;
}

/** `ScreenOrientation.lock` chưa có trong lib DOM của TypeScript và chỉ một số trình duyệt hỗ trợ. */
function hasOrientationLock(value: unknown): value is OrientationLock {
  return typeof value === 'object' && value !== null && typeof (value as { lock?: unknown }).lock === 'function';
}

function lockLandscape(): void {
  const orientation: unknown = typeof screen === 'undefined' ? undefined : screen.orientation;
  if (!hasOrientationLock(orientation)) return;
  try {
    orientation.lock('landscape').catch(() => undefined);
  } catch {
    // trình duyệt ném đồng bộ khi không cho khoá (ví dụ không ở toàn màn hình): bỏ qua
  }
}

export function isFullscreenSupported(doc: Document = document): boolean {
  return doc.fullscreenEnabled === true;
}

export function toggleFullscreen(doc: Document = document): void {
  if (doc.fullscreenElement !== null && doc.fullscreenElement !== undefined) {
    doc.exitFullscreen().catch(() => undefined);
    return;
  }
  try {
    doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => undefined);
  } catch {
    // trình duyệt cũ ném đồng bộ thay vì trả promise bị từ chối: không làm gì
  }
}

function subscribeFullscreen(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

function readFullscreen(): boolean {
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

function readFullscreenOnServer(): boolean {
  return false;
}

export function FullscreenButton() {
  const active = useSyncExternalStore(subscribeFullscreen, readFullscreen, readFullscreenOnServer);
  if (!isFullscreenSupported()) return null;
  const label = active ? vi.hud.exitFullscreen : vi.hud.fullscreen;
  return (
    <button
      type="button"
      className="dw-hud-icon-btn"
      data-testid="btn-fullscreen"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onMouseDown={keepFocusOnPointerDown}
      onClick={() => toggleFullscreen()}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
        {active ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" strokeWidth="2.5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2.5" />
        )}
      </svg>
    </button>
  );
}
