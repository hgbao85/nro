// Phản ứng của client khi nhận `kicked` (PROTOCOL.md mục 5.15, ARCHITECTURE.md mục 13.4). Mỗi lý do ra một `GameExit`;
// app/game-exit.ts quyết định hiện `kicked-dialog` (ngắt ở nơi khác, vi phạm, không hoạt động: A-312) hay về Chọn nhân
// vật kèm `char-select-notice` (A-222). Lý do lạ (server mới hơn) đi nhánh mặc định: thông báo chung như
// `PROTOCOL_VIOLATION` (PROTOCOL.md mục 13). `SERVER_SHUTDOWN` không rời màn Game: tự nối lại theo backoff.
import type { GameExit } from './game-socket-types';

export type KickAction = { kind: 'reconnect' } | { kind: 'exit'; exit: GameExit; clearToken: boolean };

const toSelect = (notice: Extract<GameExit, { kind: 'character-select' }>['notice']): KickAction => ({
  kind: 'exit',
  exit: { kind: 'character-select', notice },
  clearToken: false,
});

export function kickAction(reason: string): KickAction {
  switch (reason) {
    case 'SERVER_SHUTDOWN':
      return { kind: 'reconnect' };
    case 'LOGGED_IN_ELSEWHERE':
      return toSelect('KICKED_ELSEWHERE');
    case 'PROTOCOL_VIOLATION':
      return toSelect('KICKED_VIOLATION');
    case 'IDLE_TIMEOUT':
      return toSelect('KICKED_IDLE');
    case 'CHARACTER_DELETED':
      return toSelect('KICKED_CHARACTER_DELETED');
    case 'SESSION_REVOKED':
      return { kind: 'exit', exit: { kind: 'logged-out' }, clearToken: true };
    case 'ACCOUNT_BANNED':
      return { kind: 'exit', exit: { kind: 'banned' }, clearToken: true };
    case 'MAINTENANCE':
      return { kind: 'exit', exit: { kind: 'maintenance' }, clearToken: false };
    default:
      return toSelect('KICKED_VIOLATION');
  }
}
