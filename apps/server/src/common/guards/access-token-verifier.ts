// Xác minh access token JWT (PROTOCOL.md mục 2.2 bước 2, 10.1, 11.3): chỉ HS256 (từ chối `alg: none` và thuật toán
// khác), khoá JWT_ACCESS_SECRET, lệch đồng hồ cho phép 5 s, claim `{ sub, sid, role }` đúng kiểu.
// Chỉ hết hạn → AUTH_EXPIRED; mọi lỗi khác (sai chữ ký, sai định dạng, thiếu claim) → AUTH_INVALID.
// Dùng chung cho JwtAuthGuard (REST) và handshake Socket.IO (M3). Chữ ký được kiểm trước hạn dùng (jsonwebtoken),
// nên token giả mạo đã hết hạn vẫn là AUTH_INVALID.
import type { AccessTokenClaims, AccountRole } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';

export const ACCESS_TOKEN_ALGORITHM = 'HS256';
export const ACCESS_TOKEN_CLOCK_TOLERANCE_SEC = 5;
/** Chặn token dài bất thường trước khi giải mã (HandshakeTokenSchema dùng cùng giới hạn 1024). */
export const ACCESS_TOKEN_MAX_LEN = 1024;

const ACCOUNT_ROLES = ['PLAYER', 'MODERATOR', 'GM', 'ADMIN'] as const satisfies readonly AccountRole[];

const claimsSchema = z.object({
  sub: z.string().uuid(),
  sid: z.string().uuid(),
  role: z.enum(ACCOUNT_ROLES),
  iat: z.number().int(),
  exp: z.number().int(),
});

export type AccessTokenCheck =
  { ok: true; claims: AccessTokenClaims } | { ok: false; code: 'AUTH_INVALID' | 'AUTH_EXPIRED' };

const isExpiredError = (err: unknown): boolean => err instanceof Error && err.name === 'TokenExpiredError';

@Injectable()
export class AccessTokenVerifier {
  private readonly jwt: JwtService;

  constructor(@InjectConfig() config: AppConfig) {
    this.jwt = new JwtService({
      secret: config.JWT_ACCESS_SECRET,
      verifyOptions: { algorithms: [ACCESS_TOKEN_ALGORITHM], clockTolerance: ACCESS_TOKEN_CLOCK_TOLERANCE_SEC },
    });
  }

  verify(token: string): AccessTokenCheck {
    if (token.length === 0 || token.length > ACCESS_TOKEN_MAX_LEN) return { ok: false, code: 'AUTH_INVALID' };
    let payload: object;
    try {
      payload = this.jwt.verify<object>(token);
    } catch (err) {
      return { ok: false, code: isExpiredError(err) ? 'AUTH_EXPIRED' : 'AUTH_INVALID' };
    }
    const parsed = claimsSchema.safeParse(payload);
    return parsed.success ? { ok: true, claims: parsed.data } : { ok: false, code: 'AUTH_INVALID' };
  }
}
