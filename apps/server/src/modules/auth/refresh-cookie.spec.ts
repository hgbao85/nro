import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import {
  buildClearedRefreshCookie,
  buildRefreshCookie,
  readRefreshCookie,
  remainingSessionSec,
} from './refresh-cookie';

const TOKEN = 'v1.0b5a6c1e-2f3d-4a5b-8c7d-9e0f1a2b3c4d.0.AAAA_-bb.CCCC';
const NOW = new Date('2026-11-27T10:00:00.000Z');
const DAY_MS = 86_400_000;

describe('cookie dw_rt (PROTOCOL.md mục 10.4)', () => {
  it('ghi nhớ: Max-Age = thời gian còn lại của phiên (30 ngày lúc đăng nhập), đủ cờ bảo mật', () => {
    const header = buildRefreshCookie(
      TOKEN,
      { rememberMe: true, expiresAt: new Date(NOW.getTime() + 30 * DAY_MS) },
      { secure: false },
      NOW,
    );
    expect(header).toBe(`dw_rt=${TOKEN}; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=2592000`);
  });

  it('ghi nhớ sau khi xoay: Max-Age nhỏ dần, làm tròn xuống, không âm', () => {
    const expiresAt = new Date(NOW.getTime() + 10_999);
    expect(buildRefreshCookie(TOKEN, { rememberMe: true, expiresAt }, { secure: false }, NOW)).toMatch(/; Max-Age=10$/);
    expect(remainingSessionSec(new Date(NOW.getTime() - 5000), NOW)).toBe(0);
  });

  it('không ghi nhớ: cookie phiên (không Max-Age/Expires); Secure khi COOKIE_SECURE=true', () => {
    const header = buildRefreshCookie(
      TOKEN,
      { rememberMe: false, expiresAt: new Date(NOW.getTime() + 12 * 3_600_000) },
      { secure: true },
      NOW,
    );
    expect(header).toBe(`dw_rt=${TOKEN}; Path=/api/auth; HttpOnly; SameSite=Strict; Secure`);
    expect(header).not.toMatch(/Max-Age|Expires/i);
  });

  it('xoá cookie: Max-Age=0 đúng chuỗi của PROTOCOL.md', () => {
    expect(buildClearedRefreshCookie({ secure: false })).toBe(
      'dw_rt=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict',
    );
    expect(buildClearedRefreshCookie({ secure: true })).toMatch(/; Secure$/);
  });

  it('từ chối giá trị có ký tự phá header', () => {
    const session = { rememberMe: false, expiresAt: NOW };
    expect(() => buildRefreshCookie('a;b', session, { secure: false })).toThrow();
    expect(() => buildRefreshCookie('a\r\nSet-Cookie: x=1', session, { secure: false })).toThrow();
  });

  it('readRefreshCookie: chỉ nhận chuỗi khác rỗng', () => {
    const req = (cookies: unknown) => ({ cookies }) as unknown as Request;
    expect(readRefreshCookie(req({ dw_rt: TOKEN }))).toBe(TOKEN);
    expect(readRefreshCookie(req({ dw_rt: '' }))).toBeUndefined();
    expect(readRefreshCookie(req({ dw_rt: { forged: true } }))).toBeUndefined();
    expect(readRefreshCookie(req(undefined))).toBeUndefined();
  });
});
