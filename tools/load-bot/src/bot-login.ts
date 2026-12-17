// Đăng nhập một bot seed qua REST (P1-53, D-20, D-46): `botNNN` + `SEED_BOT_PASSWORD`, rồi lấy nhân vật đầu tiên.
// Lỗi đăng nhập được dịch thành SetupError có cách sửa; 401 đầu tiên dừng cả lượt ngay để mật khẩu sai không khoá hàng
// loạt tài khoản bot (D-13).
import { RestError, type RestClient } from './rest-client';
import { SetupError } from './setup-error';

export interface BotAccount {
  username: string;
  accessToken: string;
  refreshCookie: string | null;
  characterId: string;
  mapId: string;
}

/** `bot001`…`bot999` (luôn 3 chữ số, D-46). */
export function botUsername(index: number): string {
  return `bot${String(index).padStart(3, '0')}`;
}

/** Thông báo cách sửa cho lỗi REST khi đăng nhập (dùng chung cho bot và tài khoản quan sát). */
export function loginFailureHint(username: string, error: RestError, count: number): string {
  if (error.status === 401) {
    return (
      `Đăng nhập ${username} bị từ chối (${error.code ?? 'HTTP 401'}): SEED_BOT_PASSWORD không khớp hoặc chưa có ` +
      `tài khoản này. Chạy \`pnpm seed:bots\` với SEED_BOT_COUNT ≥ ${count} (cùng SEED_BOT_PASSWORD), rồi chạy lại.`
    );
  }
  if (error.code === 'RATE_LIMITED') {
    return (
      `Đăng nhập ${username} chạm giới hạn RATE_LIMITED. Lần chạy tải đặt RL_LOGIN_PER_10MIN_PER_IP=1000 (env của ` +
      'server hoặc apps/server/.env) rồi khởi động lại server (ARCHITECTURE.md mục 15.2).'
    );
  }
  if (error.code === 'TOO_MANY_ATTEMPTS') {
    return `Tài khoản ${username} đang bị khoá tạm vì đăng nhập sai nhiều lần (D-13); chờ hết khoá rồi chạy lại.`;
  }
  if (error.code === 'MAINTENANCE') return 'Server đang bảo trì (MAINTENANCE_MODE=true); tắt bảo trì rồi chạy lại.';
  if (error.code === 'ACCOUNT_BANNED') return `Tài khoản ${username} bị khoá (ACCOUNT_BANNED).`;
  return `Đăng nhập ${username} lỗi: ${error.message}.`;
}

export async function loginBot(rest: RestClient, index: number, password: string, count: number): Promise<BotAccount> {
  const username = botUsername(index);
  let login;
  try {
    login = await rest.login(username, password);
  } catch (error) {
    if (error instanceof RestError) throw new SetupError(loginFailureHint(username, error, count));
    throw new SetupError(`Không gọi được POST /api/auth/login cho ${username}: ${String(error)}`);
  }
  const characters = await rest.listCharacters(login.accessToken);
  const first = characters[0];
  if (first === undefined) {
    throw new SetupError(`${username} chưa có nhân vật. Chạy lại \`pnpm seed:bots\` (seed tạo mỗi bot một nhân vật).`);
  }
  return {
    username,
    accessToken: login.accessToken,
    refreshCookie: login.refreshCookie,
    characterId: first.id,
    mapId: first.mapId,
  };
}
