// Tải GET /api/public/status (60/phút/IP) vào status-store: Boot, màn Đăng nhập và màn bảo trì dùng chung.
import { api } from '../../net/clients';
import { statusStore } from '../../state/status-store';

/** Tải lại nếu dữ liệu cũ hơn `maxAgeMs`; lỗi thì giữ dữ liệu cũ và trả false (thông báo không chặn đăng nhập). */
export async function loadPublicStatus(maxAgeMs = 0): Promise<boolean> {
  const { fetchedAt } = statusStore.getState();
  if (fetchedAt !== null && Date.now() - fetchedAt < maxAgeMs) return true;
  try {
    statusStore.getState().setStatus(await api.getStatus(), Date.now());
    return true;
  } catch {
    return false;
  }
}
