import * as crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  constantTimeEqual,
  issueRefreshToken,
  MAX_REFRESH_GEN,
  REFRESH_TOKEN_RE,
  sha256Hex,
  verifyRefreshToken,
} from './refresh-token';

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) };
});

const SECRET = 'unit-test-refresh-secret-0123456789abcdef';
const SID = '0b5a6c1e-2f3d-4a5b-8c7d-9e0f1a2b3c4d';

/** Đổi đúng 1 ký tự ở vị trí `index` sang một ký tự base64url khác. */
function flipChar(token: string, index: number): string {
  const ch = token[index];
  const next = ch === 'A' ? 'B' : 'A';
  return `${token.slice(0, index)}${next}${token.slice(index + 1)}`;
}

describe('refresh token v1.{sid}.{gen}.{nonce}.{mac} (D-43)', () => {
  afterEach(() => vi.mocked(crypto.timingSafeEqual).mockClear());

  it('định dạng: 5 phần, nonce và mac 43 ký tự base64url, độ dài 129–138', () => {
    for (const gen of [0, 7, MAX_REFRESH_GEN]) {
      const token = issueRefreshToken(SECRET, SID, gen);
      expect(REFRESH_TOKEN_RE.test(token)).toBe(true);
      const parts = token.split('.');
      expect(parts).toHaveLength(5);
      expect(parts[0]).toBe('v1');
      expect(parts[1]).toBe(SID);
      expect(parts[2]).toBe(String(gen));
      expect(parts[3]).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(parts[4]).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(token.length).toBeGreaterThanOrEqual(129);
      expect(token.length).toBeLessThanOrEqual(138);
    }
  });

  it('mỗi lần cấp có nonce ngẫu nhiên khác nhau', () => {
    expect(issueRefreshToken(SECRET, SID, 0)).not.toBe(issueRefreshToken(SECRET, SID, 0));
  });

  it('token hợp lệ → { sid, gen }', () => {
    expect(verifyRefreshToken(SECRET, issueRefreshToken(SECRET, SID, 3))).toEqual({ sid: SID, gen: 3 });
  });

  it('MAC sai: sửa 1 ký tự của mac, sửa gen giữ mac, sửa nonce, khoá khác → null', () => {
    const token = issueRefreshToken(SECRET, SID, 1);
    expect(verifyRefreshToken(SECRET, flipChar(token, token.length - 1))).toBeNull();
    expect(verifyRefreshToken(SECRET, token.replace(`.${1}.`, '.2.'))).toBeNull();
    const nonceStart = token.indexOf('.', 'v1.'.length + SID.length + 1) + 1;
    expect(verifyRefreshToken(SECRET, flipChar(token, nonceStart))).toBeNull();
    expect(verifyRefreshToken('another-secret-value-0123456789', token)).toBeNull();
  });

  it('sai định dạng → null (tiền tố lạ, sid chữ hoa, gen có số 0 đầu, thiếu phần, padding)', () => {
    const token = issueRefreshToken(SECRET, SID, 5);
    const bad = [
      '',
      token.replace(/^v1/, 'v2'),
      token.replace(SID, SID.toUpperCase()),
      token.replace('.5.', '.05.'),
      token.replace('.5.', '.-5.'),
      token.split('.').slice(0, 4).join('.'),
      `${token}=`,
      `${token}.x`,
      ` ${token}`,
      token.replace(SID, 'not-a-uuid'),
    ];
    for (const raw of bad) expect(verifyRefreshToken(SECRET, raw)).toBeNull();
  });

  it('gen ở biên: 0 và 2147483647 hợp lệ; 2147483648 và 11 chữ số bị từ chối', () => {
    expect(verifyRefreshToken(SECRET, issueRefreshToken(SECRET, SID, 0))?.gen).toBe(0);
    expect(verifyRefreshToken(SECRET, issueRefreshToken(SECRET, SID, MAX_REFRESH_GEN))?.gen).toBe(MAX_REFRESH_GEN);
    expect(() => issueRefreshToken(SECRET, SID, MAX_REFRESH_GEN + 1)).toThrow(RangeError);
    expect(() => issueRefreshToken(SECRET, SID, -1)).toThrow(RangeError);
    expect(() => issueRefreshToken(SECRET, SID, 1.5)).toThrow(RangeError);
    // Tự ký đúng MAC cho gen vượt int4: vẫn bị từ chối theo biên, không phải theo MAC.
    const nonce = 'A'.repeat(43);
    for (const gen of ['2147483648', '9999999999']) {
      const mac = crypto.createHmac('sha256', SECRET).update(`${SID}|${gen}|${nonce}`).digest('base64url');
      expect(verifyRefreshToken(SECRET, `v1.${SID}.${gen}.${nonce}.${mac}`)).toBeNull();
    }
    expect(verifyRefreshToken(SECRET, `v1.${SID}.12345678901.${nonce}.${'A'.repeat(43)}`)).toBeNull();
  });

  it('so MAC bằng crypto.timingSafeEqual (hằng thời gian), không so chuỗi trực tiếp', () => {
    const token = issueRefreshToken(SECRET, SID, 2);
    verifyRefreshToken(SECRET, token);
    verifyRefreshToken(SECRET, flipChar(token, token.length - 2));
    expect(vi.mocked(crypto.timingSafeEqual)).toHaveBeenCalledTimes(2);
  });

  it('constantTimeEqual: khác độ dài → false không ném lỗi; giống → true', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });

  it('sha256Hex: 64 ký tự hex, ổn định', () => {
    const h = sha256Hex('v1.x');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex('v1.x')).toBe(h);
  });
});
