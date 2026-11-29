// Đọc thời hạn của access token JWT để biết khi nào cần refresh trước (PROTOCOL.md mục 2.4: `minValidityMs`).
// Client KHÔNG kiểm chữ ký (đó là việc của server); chỉ đọc `exp`/`iat` của payload.

/** Thời gian sống còn lại của token tại lúc nhận (ms); null khi không đọc được. */
export function readTokenLifetimeMs(token: string): number | null {
  const payload = decodePayload(token);
  if (payload === null) return null;
  const { exp, iat } = payload;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return null;
  // Dùng exp − iat để không phụ thuộc lệch đồng hồ giữa máy người chơi và server.
  if (typeof iat === 'number' && Number.isFinite(iat) && exp > iat) return (exp - iat) * 1000;
  return null;
}

/** `exp` tuyệt đối (epoch ms) khi token không có `iat`. */
export function readTokenExpiryMs(token: string): number | null {
  const payload = decodePayload(token);
  return payload !== null && typeof payload.exp === 'number' && Number.isFinite(payload.exp)
    ? payload.exp * 1000
    : null;
}

function decodePayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1];
  if (part === undefined || part.length === 0) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json: unknown = JSON.parse(atob(padded));
    return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
