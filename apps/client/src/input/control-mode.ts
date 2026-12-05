// Chọn chế độ điều khiển cảm ứng (MASTER_SPEC Phần 18, A-215, A-228): 'auto' theo media query `(pointer: coarse)`,
// 'mobile' luôn cảm ứng, 'pc' không bao giờ.
import type { ControlMode } from '../state/settings-store';

export const COARSE_POINTER_QUERY = '(pointer: coarse)';

export function resolveTouchMode(mode: ControlMode, coarse: boolean): boolean {
  switch (mode) {
    case 'mobile':
      return true;
    case 'pc':
      return false;
    case 'auto':
      return coarse;
  }
}
