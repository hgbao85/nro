// Xoá mọi state gắn với phiên khi đăng xuất, mất phiên hoặc tab đổi tài khoản (D-27, ARCHITECTURE.md mục 13.5).
// Store của các mốc sau (hud, chat…) thêm lời gọi reset vào đây.
import { characterStore } from './character-store';
import { sessionStore } from './session-store';

export function resetClientState(): void {
  sessionStore.getState().clearSession();
  characterStore.getState().reset();
}
