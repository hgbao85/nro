// Liên kết trong mail quên mật khẩu: `${PUBLIC_APP_URL}/reset-password?token=…` (PROTOCOL.md mục 10.5, NT1-11).
export const RESET_PASSWORD_PATH = '/reset-password';

/** Token trong URL hiện tại khi đang ở đường dẫn đặt lại mật khẩu; ngoài ra → null. */
export function readResetToken(location: Pick<Location, 'pathname' | 'search'>): string | null {
  if (location.pathname.replace(/\/+$/, '') !== RESET_PASSWORD_PATH) return null;
  return new URLSearchParams(location.search).get('token') ?? '';
}

/** Bỏ token khỏi thanh địa chỉ và lịch sử sau khi dùng xong (không để token nằm lại trong URL). */
export function clearResetUrl(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.replace(/\/+$/, '') === RESET_PASSWORD_PATH) window.history.replaceState(null, '', '/');
}
