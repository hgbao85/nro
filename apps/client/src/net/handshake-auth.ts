// `auth` của gói CONNECT socket game (PROTOCOL.md mục 2.1, 2.4): token lấy mới ở mỗi lần thử kết nối, còn sống ít
// nhất 30 s (tự refresh dưới Web Lock nếu thiếu); sau `AUTH_EXPIRED`/`AUTH_INVALID` thì ép refresh một lần.
// Refresh lỗi → promise bị từ chối; người gọi không bao giờ gửi CONNECT với token rỗng.
import { PROTOCOL_VERSION, type HandshakeAuth } from '@dw/shared';

/** Token còn sống ít nhất bấy nhiêu khi gửi CONNECT (PROTOCOL.md mục 2.4). */
export const SOCKET_TOKEN_MIN_VALIDITY_MS = 30_000;

export interface HandshakeAuthDeps {
  getAccessToken(o: { minValidityMs: number }): Promise<string>;
  refresh(): Promise<string>;
}

/** `clientVersion` = `CLIENT_VERSION` của app/client-version.ts, do app/game-session.ts truyền vào. */
export async function buildHandshakeAuth(
  characterId: string,
  clientVersion: string,
  deps: HandshakeAuthDeps,
  forceRefresh: boolean,
): Promise<HandshakeAuth> {
  const token = forceRefresh
    ? await deps.refresh()
    : await deps.getAccessToken({ minValidityMs: SOCKET_TOKEN_MIN_VALIDITY_MS });
  return { token, characterId, protocolVersion: PROTOCOL_VERSION, clientVersion };
}
