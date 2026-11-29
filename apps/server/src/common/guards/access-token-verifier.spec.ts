import { createHmac } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { loadConfig } from '../../infra/config/load-config';
import { AccessTokenVerifier } from './access-token-verifier';

const SECRET = 'unit-test-access-secret-0123456789abcdef';
const config: AppConfig = loadConfig({ JWT_ACCESS_SECRET: SECRET });
const verifier = new AccessTokenVerifier(config);
const CLAIMS = {
  sub: '6f1c0000-0000-4000-8000-000000000001',
  sid: '6f1c0000-0000-4000-8000-000000000002',
  role: 'PLAYER',
};
const nowSec = (): number => Math.floor(Date.now() / 1000);

const b64 = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('AccessTokenVerifier (PROTOCOL.md mục 2.2 bước 2, 11.3)', () => {
  it('token HS256 hợp lệ → claims', () => {
    const token = new JwtService({ secret: SECRET }).sign(CLAIMS, { expiresIn: 900 });
    const res = verifier.verify(token);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.claims).toMatchObject(CLAIMS);
  });

  it('chỉ hết hạn → AUTH_EXPIRED; lệch đồng hồ ≤ 5 s vẫn nhận', () => {
    const jwt = new JwtService({ secret: SECRET });
    const expired = jwt.sign({ ...CLAIMS, iat: nowSec() - 120, exp: nowSec() - 60 });
    expect(verifier.verify(expired)).toEqual({ ok: false, code: 'AUTH_EXPIRED' });
    const skewed = jwt.sign({ ...CLAIMS, iat: nowSec() - 120, exp: nowSec() - 2 });
    expect(verifier.verify(skewed).ok).toBe(true);
  });

  it('sai chữ ký, khoá khác, token giả đã hết hạn → AUTH_INVALID (không phải AUTH_EXPIRED)', () => {
    const other = new JwtService({ secret: 'another-secret-0123456789abcdef!' });
    expect(verifier.verify(other.sign(CLAIMS, { expiresIn: 900 }))).toEqual({ ok: false, code: 'AUTH_INVALID' });
    const forgedExpired = other.sign({ ...CLAIMS, iat: nowSec() - 120, exp: nowSec() - 60 });
    expect(verifier.verify(forgedExpired)).toEqual({ ok: false, code: 'AUTH_INVALID' });
  });

  it('alg: none và HS512 bị từ chối', () => {
    const payload = b64({ ...CLAIMS, iat: nowSec(), exp: nowSec() + 900 });
    expect(verifier.verify(`${b64({ alg: 'none', typ: 'JWT' })}.${payload}.`)).toEqual({
      ok: false,
      code: 'AUTH_INVALID',
    });
    const head512 = b64({ alg: 'HS512', typ: 'JWT' });
    const sig = createHmac('sha512', SECRET).update(`${head512}.${payload}`).digest('base64url');
    expect(verifier.verify(`${head512}.${payload}.${sig}`).ok).toBe(false);
  });

  it('thiếu claim hoặc sai kiểu (role lạ, sub không phải UUID) → AUTH_INVALID', () => {
    const jwt = new JwtService({ secret: SECRET });
    expect(verifier.verify(jwt.sign({ sub: CLAIMS.sub, role: 'PLAYER' }, { expiresIn: 900 })).ok).toBe(false);
    expect(verifier.verify(jwt.sign({ ...CLAIMS, role: 'ROOT' }, { expiresIn: 900 })).ok).toBe(false);
    expect(verifier.verify(jwt.sign({ ...CLAIMS, sub: 'admin' }, { expiresIn: 900 })).ok).toBe(false);
  });

  it('chuỗi rỗng, rác, quá dài → AUTH_INVALID', () => {
    for (const raw of ['', 'abc', 'a.b.c', 'x'.repeat(2000)]) {
      expect(verifier.verify(raw)).toEqual({ ok: false, code: 'AUTH_INVALID' });
    }
  });
});
