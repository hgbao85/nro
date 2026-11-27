import { describe, expect, it } from 'vitest';
import { API_ERROR_HTTP_STATUS, ApiErrorCode, ErrorCode, isViolationCode, KickReason, VIOLATION_CODES } from './codes';

describe('ErrorCode (PROTOCOL.md mục 3.3)', () => {
  it('giá trị trùng tên khoá và đủ 19 mã', () => {
    for (const [k, v] of Object.entries(ErrorCode)) expect(v).toBe(k);
    expect(Object.keys(ErrorCode)).toHaveLength(19);
    expect(Object.keys(ErrorCode)).toContain('INPUT_OVER_BUDGET');
    expect(Object.keys(ErrorCode)).not.toContain('INPUT_QUEUE_OVERFLOW'); // tràn hàng đợi không có mã (D-35)
  });

  it('đúng 6 mã tính vi phạm', () => {
    expect([...VIOLATION_CODES].sort()).toEqual(
      ['INPUT_OVER_BUDGET', 'INVALID_PAYLOAD', 'NOT_IN_GAME', 'RATE_LIMITED', 'SEQ_INVALID', 'UNKNOWN_EVENT'].sort(),
    );
    expect(isViolationCode('MAP_MISMATCH')).toBe(false);
    expect(isViolationCode('CHAT_EMPTY')).toBe(false);
    expect(isViolationCode('PAYLOAD_TOO_LARGE')).toBe(false);
    expect(isViolationCode('SEQ_INVALID')).toBe(true);
  });
});

describe('KickReason (PROTOCOL.md mục 5.15)', () => {
  it('đủ 8 lý do', () => {
    expect(Object.values(KickReason).sort()).toEqual(
      [
        'ACCOUNT_BANNED',
        'CHARACTER_DELETED',
        'IDLE_TIMEOUT',
        'LOGGED_IN_ELSEWHERE',
        'MAINTENANCE',
        'PROTOCOL_VIOLATION',
        'SERVER_SHUTDOWN',
        'SESSION_REVOKED',
      ].sort(),
    );
  });
});

describe('ApiErrorCode (PROTOCOL.md mục 10.2)', () => {
  it('giá trị trùng tên khoá, có mã tên nhân vật D-15/D-42', () => {
    for (const [k, v] of Object.entries(ApiErrorCode)) expect(v).toBe(k);
    expect(ApiErrorCode.NAME_INVALID).toBe('NAME_INVALID');
    expect(ApiErrorCode.NAME_RESERVED).toBe('NAME_RESERVED');
    expect(ApiErrorCode.SERVICE_UNAVAILABLE).toBe('SERVICE_UNAVAILABLE');
  });

  it('mỗi mã có đúng một HTTP status', () => {
    expect(Object.keys(API_ERROR_HTTP_STATUS).sort()).toEqual(Object.keys(ApiErrorCode).sort());
    expect(API_ERROR_HTTP_STATUS.NAME_RESERVED).toBe(400);
    expect(API_ERROR_HTTP_STATUS.NAME_TAKEN).toBe(409);
    expect(API_ERROR_HTTP_STATUS.TOO_MANY_ATTEMPTS).toBe(429);
    expect(API_ERROR_HTTP_STATUS.SERVICE_UNAVAILABLE).toBe(503);
  });
});
