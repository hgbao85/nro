// PROTOCOL.md mục 2.3, ARCHITECTURE.md mục 13.4, A-222: mỗi mã connect_error → đúng một hành động; mã lạ → nhánh mặc
// định như INTERNAL (PROTOCOL.md mục 13).
import { RECONNECT_DELAY_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  connectErrorAction,
  countsAsInternal,
  INTERNAL_MAX_ATTEMPTS,
  RATE_LIMIT_JITTER_MS,
  type ConnectErrorContext,
} from './connect-error-policy';

const ctx = (over: Partial<ConnectErrorContext> = {}): ConnectErrorContext => ({
  authRetryUsed: false,
  internalAttempts: 1,
  random: () => 0,
  ...over,
});

describe('connectErrorAction', () => {
  it('PROTOCOL_MISMATCH → tải lại vì bản mới', () => {
    expect(connectErrorAction({ code: 'PROTOCOL_MISMATCH' }, ctx())).toEqual({ kind: 'reload-for-version' });
  });

  it.each(['AUTH_EXPIRED', 'AUTH_INVALID'])('%s: lần đầu refresh rồi nối lại, lần hai mất phiên', (code) => {
    expect(connectErrorAction({ code }, ctx())).toEqual({ kind: 'refresh-then-connect' });
    expect(connectErrorAction({ code }, ctx({ authRetryUsed: true }))).toEqual({ kind: 'auth-lost' });
  });

  it('RATE_LIMITED: retryAfterMs + ngẫu nhiên 0..500 ms; thiếu retryAfterMs thì RECONNECT_DELAY_MS', () => {
    expect(connectErrorAction({ code: 'RATE_LIMITED', retryAfterMs: 4_000 }, ctx())).toEqual({
      kind: 'retry-after',
      delayMs: 4_000,
    });
    expect(connectErrorAction({ code: 'RATE_LIMITED', retryAfterMs: 4_000 }, ctx({ random: () => 0.999 }))).toEqual({
      kind: 'retry-after',
      delayMs: 4_000 + Math.round(0.999 * RATE_LIMIT_JITTER_MS),
    });
    expect(connectErrorAction({ code: 'RATE_LIMITED' }, ctx({ random: () => 0.5 }))).toEqual({
      kind: 'retry-after',
      delayMs: RECONNECT_DELAY_MS + 250,
    });
  });

  it('INTERNAL: thử lại có backoff tới lần thứ 5 thì khung lỗi server', () => {
    for (let n = 1; n < INTERNAL_MAX_ATTEMPTS; n += 1) {
      expect(connectErrorAction({ code: 'INTERNAL' }, ctx({ internalAttempts: n }))).toEqual({ kind: 'retry-backoff' });
    }
    expect(connectErrorAction({ code: 'INTERNAL' }, ctx({ internalAttempts: INTERNAL_MAX_ATTEMPTS }))).toEqual({
      kind: 'exit',
      exit: { kind: 'server-error' },
    });
  });

  it('mã lạ (server mới hơn) đi nhánh mặc định như INTERNAL', () => {
    expect(connectErrorAction({ code: 'SOMETHING_NEW' }, ctx())).toEqual({ kind: 'retry-backoff' });
    expect(connectErrorAction({ code: '' }, ctx({ internalAttempts: 5 }))).toEqual({
      kind: 'exit',
      exit: { kind: 'server-error' },
    });
    expect(countsAsInternal('SOMETHING_NEW')).toBe(true);
    expect(countsAsInternal('INTERNAL')).toBe(true);
    expect(countsAsInternal('SERVER_FULL')).toBe(false);
  });

  it.each([
    ['ACCOUNT_BANNED', { kind: 'banned' }],
    ['MAINTENANCE', { kind: 'maintenance' }],
    ['CHARACTER_NOT_FOUND', { kind: 'character-select', notice: 'GAME_CHARACTER_MISSING' }],
    ['SERVER_FULL', { kind: 'character-select', notice: 'GAME_SERVER_FULL' }],
  ] as const)('%s → rời màn Game', (code, exit) => {
    expect(connectErrorAction({ code }, ctx())).toEqual({ kind: 'exit', exit });
  });
});
