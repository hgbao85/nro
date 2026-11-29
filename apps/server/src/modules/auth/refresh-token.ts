// Refresh token `dw_rt` (D-43; PROTOCOL.md mục 10.4; DATABASE.md mục 4.1): v1.{sid}.{gen}.{nonce}.{mac},
// mac = HMAC-SHA256(REFRESH_TOKEN_SECRET, `${sid}|${gen}|${nonce}`), base64url không padding.
// Server kiểm định dạng và MAC (so hằng thời gian) TRƯỚC mọi truy vấn DB; DB chỉ lưu SHA-256 hex của cả chuỗi.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { REFRESH_TOKEN_VERSION } from '@dw/shared';

export const REFRESH_TOKEN_RE =
  /^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(0|[1-9][0-9]{0,9})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/;
/** Giới hạn kiểu Int (int4) của `auth_sessions.current_gen`. */
export const MAX_REFRESH_GEN = 2_147_483_647;
const NONCE_BYTES = 32; // 256-bit → 43 ký tự base64url

export interface RefreshTokenParts {
  sid: string;
  gen: number;
}

export const sha256Hex = (raw: string): string => createHash('sha256').update(raw, 'utf8').digest('hex');

const macOf = (secret: string, sid: string, gen: number, nonce: string): string =>
  createHmac('sha256', secret).update(`${sid}|${gen}|${nonce}`, 'utf8').digest('base64url');

/** So hai chuỗi ASCII cùng độ dài bằng `timingSafeEqual`; khác độ dài → false (không ném lỗi). */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function issueRefreshToken(secret: string, sid: string, gen: number): string {
  if (!Number.isInteger(gen) || gen < 0 || gen > MAX_REFRESH_GEN) throw new RangeError(`gen ngoài biên: ${gen}`);
  const nonce = randomBytes(NONCE_BYTES).toString('base64url');
  return `${REFRESH_TOKEN_VERSION}.${sid}.${gen}.${nonce}.${macOf(secret, sid, gen, nonce)}`;
}

/** null = sai định dạng, `gen` vượt int4 hoặc MAC sai → 401 REFRESH_INVALID, KHÔNG thu hồi phiên nào (D-43). */
export function verifyRefreshToken(secret: string, raw: string): RefreshTokenParts | null {
  const m = REFRESH_TOKEN_RE.exec(raw);
  if (m === null) return null;
  const [, sid = '', genText = '', nonce = '', mac = ''] = m;
  const gen = Number(genText);
  if (!Number.isSafeInteger(gen) || gen > MAX_REFRESH_GEN) return null;
  // So chuỗi đã mã hoá (cả hai đúng 43 ký tự ASCII) nên biến thể base64url không chuẩn của cùng MAC cũng bị từ chối.
  return constantTimeEqual(mac, macOf(secret, sid, gen, nonce)) ? { sid, gen } : null;
}
