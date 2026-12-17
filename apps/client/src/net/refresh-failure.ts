// Phân nhánh khi refresh lỗi — một chỗ dùng chung cho REST (api-client), refresh chủ động, Boot và socket game (M3)
// (PROTOCOL.md mục 2.4, ARCHITECTURE.md mục 13.4, QA-P0-55):
// - 401 REFRESH_INVALID → xoá token trong RAM, về Login (mất phiên duy nhất);
// - 403 ACCOUNT_BANNED → về Login kèm thông báo; tab đổi tài khoản (D-27) → về Login kèm thông báo;
// - 503 MAINTENANCE → màn bảo trì (cookie giữ nguyên, D-43);
// - 503 SERVICE_UNAVAILABLE, 429, 500, lỗi mạng → KHÔNG đăng xuất: người gọi báo lỗi thử lại được;
// - refresh của phiên cũ (`stale`, phản hồi tới sau khi tab đã đăng xuất/đăng nhập lại, QA-P1-14) → không làm gì.
import { showScreen } from '../state/screen-store';
import { resetClientState } from '../state/reset-client-state';
import { AuthRefreshError, type RefreshFailureBranch, type RefreshFailureCode } from './auth-client';

export type { RefreshFailureBranch } from './auth-client';

export function classifyRefreshFailure(code: RefreshFailureCode): RefreshFailureBranch {
  switch (code) {
    case 'REFRESH_INVALID':
      return 'logged-out';
    case 'ACCOUNT_BANNED':
      return 'banned';
    case 'ACCOUNT_CHANGED':
      return 'account-changed';
    case 'MAINTENANCE':
      return 'maintenance';
    default:
      return 'transient';
  }
}

export function handleRefreshFailure(err: unknown): RefreshFailureBranch {
  const error = err instanceof AuthRefreshError ? err : null;
  if (error?.stale === true) return 'transient';
  const branch = classifyRefreshFailure(error?.code ?? 'NETWORK');
  switch (branch) {
    case 'logged-out':
      resetClientState();
      showScreen('login', { notice: error?.hadSession === true ? 'SESSION_EXPIRED' : null });
      break;
    case 'banned':
      resetClientState();
      showScreen('login', { notice: 'ACCOUNT_BANNED' });
      break;
    case 'account-changed':
      resetClientState(); // không gọi /api/auth/logout: cookie hiện tại thuộc tài khoản kia (D-27)
      showScreen('login', { notice: 'ACCOUNT_CHANGED' });
      break;
    case 'maintenance':
      showScreen('maintenance');
      break;
    case 'transient':
      break;
  }
  return branch;
}
