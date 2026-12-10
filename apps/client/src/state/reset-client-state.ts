// Xoá mọi state gắn với phiên khi đăng xuất, mất phiên hoặc tab đổi tài khoản (D-27, ARCHITECTURE.md mục 13.5).
// Store gắn với phiên mới thêm lời gọi reset vào đây. `settings-store` không bị xoá: là cài đặt của trình duyệt.
import { characterStore } from './character-store';
import { chatStore } from './chat-store';
import { hudStore } from './hud-store';
import { sessionStore } from './session-store';
import { systemNoticeStore } from './system-notice-store';

export function resetClientState(): void {
  sessionStore.getState().clearSession();
  characterStore.getState().reset();
  hudStore.getState().reset();
  systemNoticeStore.getState().reset();
  chatStore.getState().reset();
}
