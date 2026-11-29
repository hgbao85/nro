// Cookie refresh `dw_rt` (PROTOCOL.md mục 10.4, D-12): HttpOnly; SameSite=Strict; Path=/api/auth; Secure khi
// COOKIE_SECURE=true. "Ghi nhớ" → Max-Age = thời gian còn lại của phiên (hạn tuyệt đối, không gia hạn khi xoay);
// không ghi nhớ → cookie phiên (không Max-Age/Expires), server tự hết hạn sau REFRESH_TTL_SESSION_HOURS.
// Ghi header thủ công: `res.clearCookie` của Express 5 không đặt `Max-Age=0` như PROTOCOL.md yêu cầu.
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } from '@dw/shared';
import type { Request, Response } from 'express';

export interface RefreshCookieOptions {
  secure: boolean;
}

export interface RefreshCookieSession {
  rememberMe: boolean;
  expiresAt: Date;
}

const BASE_ATTRIBUTES = `Path=${REFRESH_COOKIE_PATH}; HttpOnly; SameSite=Strict`;
const TOKEN_VALUE_RE = /^[A-Za-z0-9._-]+$/;

/** `floor((expiresAt − now) / 1000)` giây, không âm. */
export const remainingSessionSec = (expiresAt: Date, now: Date): number =>
  Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));

export function buildRefreshCookie(
  token: string,
  session: RefreshCookieSession,
  options: RefreshCookieOptions,
  now: Date = new Date(),
): string {
  if (!TOKEN_VALUE_RE.test(token)) throw new Error('refresh token chứa ký tự không hợp lệ cho cookie');
  const parts = [`${REFRESH_COOKIE_NAME}=${token}`, BASE_ATTRIBUTES];
  if (session.rememberMe) parts.push(`Max-Age=${remainingSessionSec(session.expiresAt, now)}`);
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

/** `dw_rt=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict` (+ Secure khi bật). */
export function buildClearedRefreshCookie(options: RefreshCookieOptions): string {
  const parts = [`${REFRESH_COOKIE_NAME}=`, `Path=${REFRESH_COOKIE_PATH}`, 'Max-Age=0', 'HttpOnly', 'SameSite=Strict'];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function setRefreshCookie(
  res: Response,
  token: string,
  session: RefreshCookieSession,
  options: RefreshCookieOptions,
  now?: Date,
): void {
  res.append('Set-Cookie', buildRefreshCookie(token, session, options, now));
}

export function clearRefreshCookie(res: Response, options: RefreshCookieOptions): void {
  res.append('Set-Cookie', buildClearedRefreshCookie(options));
}

/** Giá trị cookie `dw_rt` đã được cookie-parser đọc; không phải chuỗi (ví dụ cookie JSON `j:`) → undefined. */
export function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value: unknown = (cookies as Record<string, unknown>)[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
