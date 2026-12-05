// Đăng xuất chủ động: đóng socket game trước (`client namespace disconnect`, server gỡ entity ngay — D-26, PROTOCOL.md
// mục 8.4), rồi POST /api/auth/logout (thu hồi phiên, kick socket của sid — D-30), xoá state, về Đăng nhập.
// Lỗi (mạng, 5xx) → ném lại để UI báo và cho thử lại; cookie khi đó có thể vẫn còn hiệu lực nên không giả vờ đã thoát.
import { resetClientState } from '../state/reset-client-state';
import { showScreen } from '../state/screen-store';
import { api } from './clients';
import { closeActiveGameConnection } from './game-connection-registry';

export async function logoutSession(): Promise<void> {
  closeActiveGameConnection('logout');
  await api.logout();
  resetClientState();
  showScreen('login', { notice: 'LOGGED_OUT' });
}
