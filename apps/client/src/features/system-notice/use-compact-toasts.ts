// Bố cục gọn của toast `system-notice` trên màn thấp (QA-P1-11, A-351): theo dõi media query chiều cao viewport, cập nhật khi
// xoay máy hoặc đổi cỡ cửa sổ. Không có `matchMedia` (môi trường test) thì là bố cục chồng.
import { useSyncExternalStore } from 'react';

/**
 * Màn thấp: điện thoại xoay ngang (cao 320–430 CSS px) và cửa sổ thấp. Máy tính bảng và desktop thường (cao ≥ 600 px)
 * giữ bố cục chồng.
 */
export const COMPACT_TOASTS_QUERY = '(max-height: 540px)';

function compactQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(COMPACT_TOASTS_QUERY) : null;
}

function subscribe(onChange: () => void): () => void {
  const query = compactQuery();
  if (query === null) return () => undefined;
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function readCompact(): boolean {
  return compactQuery()?.matches ?? false;
}

function readCompactOnServer(): boolean {
  return false;
}

export function useCompactToasts(): boolean {
  return useSyncExternalStore(subscribe, readCompact, readCompactOnServer);
}
