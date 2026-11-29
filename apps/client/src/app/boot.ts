// Màn Boot (ARCHITECTURE.md mục 6.2): URL đặt lại mật khẩu → ResetPassword (token bỏ khỏi URL ngay); còn lại gọi
// GET /api/public/status, so bundle với `minClientVersion` và `protocolVersion` (PROTOCOL.md mục 13 bước 2, A-183: cũ
// hơn → tải lại trang một lần), rồi POST /api/auth/refresh đúng một lần: thành công → CharacterSelect; 401 → Login;
// 403 → Login kèm thông báo; 503 MAINTENANCE → màn bảo trì; lỗi tạm thời → ở lại Boot với nút Thử lại (không đăng
// xuất, cookie giữ nguyên).
import { loadPublicStatus } from '../features/auth/public-status';
import { clearResetUrl, readResetToken } from '../features/auth/reset-url';
import { AuthRefreshError } from '../net/auth-client';
import { authClient } from '../net/clients';
import type { ClientErrorCode } from '../net/http';
import { handleRefreshFailure } from '../net/refresh-failure';
import { showScreen } from '../state/screen-store';
import { statusStore } from '../state/status-store';
import { isBundleOutdated } from './client-version';
import { clearVersionReloadFlag, reloadOnceForNewVersion } from './version-reload';

export type BootResult =
  | { kind: 'done' }
  | { kind: 'failed'; code: ClientErrorCode }
  /** Bundle cũ hơn server (A-183): `reloading` = đã gọi tải lại trang; false = đã tải lại một lần mà vẫn cũ. */
  | { kind: 'outdated'; reloading: boolean };

let running: Promise<BootResult> | null = null;

/** Chạy Boot; lời gọi trong lúc đang chạy (StrictMode gọi effect 2 lần ở dev) dùng chung lần chạy đó. */
export function runBoot(): Promise<BootResult> {
  if (running !== null) return running;
  const current = boot().finally(() => {
    if (running === current) running = null;
  });
  running = current;
  return current;
}

async function boot(): Promise<BootResult> {
  const resetToken = readResetToken(window.location);
  if (resetToken !== null) {
    clearResetUrl(); // token chỉ còn trong RAM; bỏ khỏi URL ngay sau khi đọc (PROTOCOL.md mục 11.5)
    void loadPublicStatus();
    showScreen('reset-password', { resetToken });
    return { kind: 'done' };
  }
  // Lỗi không chặn: thông báo chỉ để hiển thị, server mới là bên quyết định bảo trì; không có status thì bỏ qua bước
  // so bản (handshake socket kiểm lại).
  if (await loadPublicStatus()) {
    const status = statusStore.getState().status;
    if (status !== null && isBundleOutdated(status)) {
      return { kind: 'outdated', reloading: reloadOnceForNewVersion('boot') };
    }
    clearVersionReloadFlag('boot'); // chỉ cờ do Boot đặt; cờ của PROTOCOL_MISMATCH do handshake tự xoá (A-183)
  }
  try {
    await authClient.getAccessToken();
    showScreen('character-select');
    return { kind: 'done' };
  } catch (err) {
    if (handleRefreshFailure(err) !== 'transient') return { kind: 'done' };
    const code = err instanceof AuthRefreshError && err.code !== 'ACCOUNT_CHANGED' ? err.code : 'NETWORK';
    return { kind: 'failed', code };
  }
}
