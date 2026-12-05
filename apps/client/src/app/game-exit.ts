// Định tuyến khi rời màn Game (ARCHITECTURE.md mục 6.2, 13.4; A-222). M3: kick và từ chối handshake đưa về Chọn nhân
// vật kèm `char-select-notice`; lỗi không tự gỡ được hiện khung `game-error` ngay trong màn Game. M4 (P1-49) chỉ sửa file
// này (và features/system-notice) để hiện `kicked-dialog` trước.
import { authClient } from '../net/clients';
import type { GameExit } from '../net/game-socket-types';
import { hudStore } from '../state/hud-store';
import { resetClientState } from '../state/reset-client-state';
import { showScreen } from '../state/screen-store';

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
      showScreen('character-select', { notice: exit.notice });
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
