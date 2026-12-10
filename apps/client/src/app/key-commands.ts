// Phím lệnh của màn Game (MASTER_SPEC Phần 18; NT1-35; A-308): C / M / O bật tắt cửa sổ, Enter mở ô chat, Esc đóng lần
// lượt cửa sổ → menu cảm ứng → khung chat. Không làm gì khi đang có khung lỗi `game-error` hoặc `kicked-dialog`; Enter
// không mở chat khi đang mở cửa sổ. Phím gõ trong ô nhập không tới đây (input/keyboard-controls.ts bỏ qua ô nhập).
// Phím cửa sổ (Esc, C, M, O) khi đang mở cửa sổ mà socket đã đóng hẳn (`closed`, ví dụ sau lần Đăng xuất lỗi trong Cài
// đặt, A-310) thì bật khung `game-error` loại `closed` rồi đóng cửa sổ (không bật tắt hay đổi sang cửa sổ khác), bất kể
// cửa sổ nào và đã bấm Đăng xuất hay chưa (A-348). Quy tắc của phím chỉ xét socket; nút X và nền của từng cửa sổ có quy
// tắc riêng (Cài đặt chỉ bật khung lỗi sau lần bấm Đăng xuất, A-340). Lệnh này chạy ở pha capture trên `window`, đóng
// cửa sổ trước khi listener Esc của ui/modal.tsx kịp chạy, nên Esc ở màn Game theo quy tắc của phím; riêng khi focus
// đang ở ô nhập (`input`, ví dụ thanh trượt trong Cài đặt) phím không tới đây, chỉ listener của ui/modal.tsx chạy.
import type { KeyCommand } from '../input/keyboard-controls';
import { chatStore, type ChatStore } from '../state/chat-store';
import { hudStore, type HudStore, type HudStoreState } from '../state/hud-store';

export interface KeyCommandStores {
  readonly hud: HudStore;
  readonly chat: ChatStore;
}

/** Socket đã đóng hẳn mà còn cửa sổ mở: bật `game-error` loại `closed` và đóng cửa sổ. Trả true khi đã xử lý. */
function closeWindowOnClosedSocket(hud: HudStoreState): boolean {
  if (hud.openWindow === null || hud.connection !== 'closed') return false;
  hud.setFatal({ kind: 'closed' });
  hud.closeWindow();
  return true;
}

export function runKeyCommand(
  command: KeyCommand,
  stores: KeyCommandStores = { hud: hudStore, chat: chatStore },
): void {
  const hud = stores.hud.getState();
  if (hud.fatal !== null || hud.kicked !== null) return;
  if (command !== 'chat' && closeWindowOnClosedSocket(hud)) return;
  switch (command) {
    case 'toggle-character-info':
      hud.toggleWindow('character-info');
      return;
    case 'toggle-world-map':
      hud.toggleWindow('world-map');
      return;
    case 'toggle-settings':
      hud.toggleWindow('settings');
      return;
    case 'chat':
      if (hud.openWindow !== null) return;
      hud.setTouchMenuOpen(false);
      stores.chat.getState().requestInput();
      return;
    case 'close-window': {
      if (hud.openWindow !== null) {
        hud.closeWindow();
        return;
      }
      if (hud.touchMenuOpen) {
        hud.setTouchMenuOpen(false);
        return;
      }
      const chat = stores.chat.getState();
      if (chat.expanded) chat.collapse();
      return;
    }
  }
}
