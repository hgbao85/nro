import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import type { AppRequest } from '../../common/http/app-request';
import { forgotEmailRateKey } from './auth-rate-limits';
import { isOriginAllowed } from './origin.guard';
import { buildPasswordResetMail, passwordResetLink } from './password-reset-mail';
import { accountTakenCode } from './prisma-unique';
import { sha256Hex } from './refresh-token';
import { requestMetaOf } from './request-meta';

const ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const TOKEN = 'A'.repeat(43);

describe('isOriginAllowed (PROTOCOL.md mục 11.5)', () => {
  it("'required': thiếu hoặc lạ → từ chối; thuộc CORS_ORIGINS → nhận", () => {
    expect(isOriginAllowed(undefined, ORIGINS, 'required')).toBe(false);
    expect(isOriginAllowed('http://evil.test', ORIGINS, 'required')).toBe(false);
    expect(isOriginAllowed('null', ORIGINS, 'required')).toBe(false);
    expect(isOriginAllowed('http://127.0.0.1:5173', ORIGINS, 'required')).toBe(true);
  });
  it("'optional': thiếu → nhận, lạ → từ chối", () => {
    expect(isOriginAllowed(undefined, ORIGINS, 'optional')).toBe(true);
    expect(isOriginAllowed('http://localhost:5174', ORIGINS, 'optional')).toBe(false);
  });
});

describe('forgotEmailRateKey', () => {
  it('khoá theo sha256(email đã trim + lowercase); body sai → bỏ luật', () => {
    const req = (body: unknown) => ({ body }) as unknown as AppRequest;
    expect(forgotEmailRateKey(req({ email: '  Player@Example.TEST ' }))).toBe(sha256Hex('player@example.test'));
    expect(forgotEmailRateKey(req({ email: 'not-an-email' }))).toBeUndefined();
    expect(forgotEmailRateKey(req(undefined))).toBeUndefined();
  });
});

describe('thư đặt lại mật khẩu', () => {
  it('link `${PUBLIC_APP_URL}/reset-password?token=…`, bỏ dấu / thừa ở gốc', () => {
    expect(passwordResetLink('http://localhost:5173', TOKEN)).toBe(
      `http://localhost:5173/reset-password?token=${TOKEN}`,
    );
    expect(passwordResetLink('https://play.example.test/', TOKEN)).toBe(
      `https://play.example.test/reset-password?token=${TOKEN}`,
    );
  });
  it('văn bản thuần chứa link và thời hạn', () => {
    const mail = buildPasswordResetMail('a@example.test', 'http://x/reset-password?token=t', 30);
    expect(mail.to).toBe('a@example.test');
    expect(mail.text).toContain('http://x/reset-password?token=t');
    expect(mail.text).toContain('30 phút');
    expect(mail.html).toBeUndefined();
  });
});

describe('accountTakenCode (P2002)', () => {
  const p2002 = (target: unknown) =>
    new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target },
    });
  it('email / username_normalized → mã 409 tương ứng; lỗi khác → null', () => {
    expect(accountTakenCode(p2002(['email']))).toBe('EMAIL_TAKEN');
    expect(accountTakenCode(p2002(['usernameNormalized']))).toBe('USERNAME_TAKEN');
    expect(accountTakenCode(p2002('accounts_username_normalized_key'))).toBe('USERNAME_TAKEN');
    expect(accountTakenCode(p2002(['refresh_token_hash']))).toBeNull();
    expect(accountTakenCode(new Error('x'))).toBeNull();
  });
});

describe('requestMetaOf', () => {
  it('IP từ socket (IPv4-mapped chuẩn hoá), user-agent cắt 256 ký tự, IP lạ → null', () => {
    const req = (remoteAddress: string | undefined, ua?: string) =>
      ({ socket: { remoteAddress }, headers: ua === undefined ? {} : { 'user-agent': ua } }) as unknown as Request;
    expect(requestMetaOf(req('::ffff:10.0.0.7', 'u'.repeat(300)))).toEqual({
      ip: '10.0.0.7',
      userAgent: 'u'.repeat(256),
    });
    expect(requestMetaOf(req(undefined))).toEqual({ ip: null, userAgent: null });
  });
});
