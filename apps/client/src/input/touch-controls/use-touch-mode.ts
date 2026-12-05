// Chế độ điều khiển cảm ứng hiện tại (MASTER_SPEC Phần 18): media query `(pointer: coarse)` + `controlMode` của
// settings-store ('auto' | 'pc' | 'mobile'), cập nhật khi một trong hai đổi.
import { useSyncExternalStore } from 'react';
import { useSettingsStore } from '../../state/hooks';
import { COARSE_POINTER_QUERY, resolveTouchMode } from '../control-mode';

function coarseQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(COARSE_POINTER_QUERY) : null;
}

function subscribeCoarse(onChange: () => void): () => void {
  const query = coarseQuery();
  if (query === null) return () => undefined;
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function readCoarse(): boolean {
  return coarseQuery()?.matches ?? false;
}

function readCoarseOnServer(): boolean {
  return false;
}

export function useTouchMode(): boolean {
  const controlMode = useSettingsStore((s) => s.controlMode);
  const coarse = useSyncExternalStore(subscribeCoarse, readCoarse, readCoarseOnServer);
  return resolveTouchMode(controlMode, coarse);
}
