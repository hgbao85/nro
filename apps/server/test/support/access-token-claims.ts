// Đọc claim của access token JWT HS256 mà server cấp (PROTOCOL.md mục 10.1): chỉ giải mã phần payload để kiểm thời hạn
// (`exp − iat` = ACCESS_TOKEN_TTL_SEC, NT1-10), không kiểm chữ ký (đã có test riêng của guard JWT).
import { z } from 'zod';

const headerSchema = z.object({ alg: z.string(), typ: z.string().optional() });
const claimsSchema = z.object({
  sub: z.string(),
  sid: z.string(),
  role: z.string(),
  iat: z.number().int(),
  exp: z.number().int(),
});

export type AccessTokenClaims = z.output<typeof claimsSchema>;

const decodePart = (part: string | undefined): unknown =>
  JSON.parse(Buffer.from(part ?? '', 'base64url').toString('utf8'));

export function accessTokenParts(jwt: string): { alg: string; claims: AccessTokenClaims } {
  const [header, payload] = jwt.split('.');
  return { alg: headerSchema.parse(decodePart(header)).alg, claims: claimsSchema.parse(decodePart(payload)) };
}
