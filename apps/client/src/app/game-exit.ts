// Định tuyến khi rời màn Game (ARCHITECTURE.md mục 6.2, 13.4; A-222, A-312). Bị ngắt vì đăng nhập ở nơi khác, vi phạm
// hoặc không hoạt động → `kicked-dialog` ngay trong màn Game; nhân vật bị xoá, khu đầy, không tìm thấy nhân vật → về Chọn
// nhân vật kèm `char-select-notice`; lỗi không tự gỡ được → khung `game-error` trong màn Game. Hai lối thoát chủ động
// (Cài đặt, `kicked-dialog`, `game-back`) đóng socket trước để server lưu và gỡ entity ngay (D-26).
import { authClient } from '../net/clients';
import { closeActiveGameConnection } from '../net/game-connection-registry';
import type { GameExit, GameNoticeCode } from '../net/game-socket-types';
import { hudStore, type KickedDialogReason } from '../state/hud-store';
import { resetClientState } from '../state/reset-client-state';
import { showScreen } from '../state/screen-store';

const DIALOG_NOTICES: ReadonlySet<GameNoticeCode> = new Set<GameNoticeCode>([
  'KICKED_ELSEWHERE',
  'KICKED_VIOLATION',
  'KICKED_IDLE',
]);

const isDialogNotice = (notice: GameNoticeCode): notice is KickedDialogReason => DIALOG_NOTICES.has(notice);

export function routeGameExit(exit: GameExit): void {
  switch (exit.kind) {
    case 'logged-out':
      authClient.clearAccessToken();
      resetClientState();
      showScreen('login', { notice: 'SESSION_EXPIRED' });
      return;
    case 'banned':
      authClient.clearAccessToken();
      resetClientState();
      showScreen('login', { notice: 'ACCOUNT_BANNED' });
      return;
    case 'maintenance':
      showScreen('maintenance');
      return;
    case 'character-select':
      if (isDialogNotice(exit.notice)) hudStore.getState().setKicked(exit.notice);
      else showScreen('character-select', { notice: exit.notice });
      return;
    case 'version-stuck':
      hudStore.getState().setFatal({ kind: 'version' });
      return;
    case 'server-error':
      hudStore.getState().setFatal({ kind: 'server' });
      return;
    case 'protocol-fault':
      hudStore.getState().setFatal({ kind: 'map-load' });
      return;
  }
}

/** "Về chọn nhân vật" (Cài đặt, `kicked-dialog`, `game-back`): đóng socket trước rồi mới đổi màn. */
export function leaveToCharacterSelect(): void {
  closeActiveGameConnection('leave');
  showScreen('character-select');
}

/**
 * "Vào lại" của `kicked-dialog`: dựng lại màn Game với cùng nhân vật đã chọn, phiên socket mới. Xoá HUD trước để lần
 * render đầu của màn mới không còn hộp thoại và thế giới của phiên cũ (cleanup của màn cũ chạy sau lần render đó).
 */
export function reenterGame(): void {
  hudStore.getState().reset();
  showScreen('game', { remount: true });
}
