// Đăng xuất chủ động: POST /api/auth/logout (thu hồi phiên, kick socket của sid — D-30), xoá state, về Đăng nhập.
// Lỗi (mạng, 5xx) → ném lại để UI báo và cho thử lại; cookie khi đó có thể vẫn còn hiệu lực nên không giả vờ đã thoát.
import { resetClientState } from '../state/reset-client-state';
import { showScreen } from '../state/screen-store';
import { api } from './clients';

export async function logoutSession(): Promise<void> {
  await api.logout();
  resetClientState();
  showScreen('login', { notice: 'LOGGED_OUT' });
}
