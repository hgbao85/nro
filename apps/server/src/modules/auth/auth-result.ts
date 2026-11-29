// Kết quả đăng ký/đăng nhập/refresh thành công → `AuthResponse` + cookie `dw_rt` (PROTOCOL.md mục 10.3, 10.4).
import type { AuthResponse } from '@dw/shared';
import type { Response } from 'express';
import type { AppConfig } from '../../infra/config/app-config';
import { toAccountDto } from '../account/account-dto';
import type { AccountRecord } from '../account/account.repository';
import type { IssuedSession } from './auth-session.service';
import { type RefreshCookieOptions, setRefreshCookie } from './refresh-cookie';

export interface AuthResult {
  account: AccountRecord;
  session: IssuedSession;
  accessToken: string;
}

export const refreshCookieOptionsOf = (config: Pick<AppConfig, 'COOKIE_SECURE'>): RefreshCookieOptions => ({
  secure: config.COOKIE_SECURE,
});

/** Đặt cookie phiên/bền theo phiên gốc rồi trả body; không bao giờ trả `sid`, hash hay trường nội bộ. */
export function sendAuthResult(res: Response, result: AuthResult, cookie: RefreshCookieOptions): AuthResponse {
  setRefreshCookie(res, result.session.refreshToken, result.session, cookie, result.session.issuedAt);
  return { accessToken: result.accessToken, account: toAccountDto(result.account) };
}
