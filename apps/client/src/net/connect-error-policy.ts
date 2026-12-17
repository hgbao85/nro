// Phản ứng của client theo mã `connect_error` (PROTOCOL.md mục 2.3, ARCHITECTURE.md mục 13.4, A-222). Hàm thuần:
// `GameSocket` thực thi hành động. Mã lạ (server mới hơn) đi nhánh mặc định như `INTERNAL` (PROTOCOL.md mục 13).
import { RECONNECT_DELAY_MS } from '@dw/shared';
import type { GameExit } from './game-socket-types';

export type ConnectErrorAction =
  | { kind: 'reload-for-version' }
  | { kind: 'refresh-then-connect' }
  | { kind: 'auth-lost' }
  | { kind: 'retry-after'; delayMs: number }
  | { kind: 'retry-backoff' }
  | { kind: 'exit'; exit: GameExit };

/**
 * `INTERNAL` (hoặc mã lạ, hoặc quá 12 s kể từ lúc gửi gói CONNECT mà chưa có welcome; thời gian chờ refresh không tính)
 * lần thứ 5 liên tiếp → khung lỗi `game-error`.
 */
export const INTERNAL_MAX_ATTEMPTS = 5;
/** `RATE_LIMITED`: chờ `retryAfterMs` + ngẫu nhiên 0..500 ms (PROTOCOL.md mục 2.3). */
export const RATE_LIMIT_JITTER_MS = 500;

/** Mã có nhánh riêng; mọi mã khác (kể cả `INTERNAL` và mã lạ) là "kiểu INTERNAL" và tăng bộ đếm lần thử. */
const EXPLICIT_CODES: ReadonlySet<string> = new Set([
  'PROTOCOL_MISMATCH',
  'AUTH_EXPIRED',
  'AUTH_INVALID',
  'RATE_LIMITED',
  'ACCOUNT_BANNED',
  'MAINTENANCE',
  'CHARACTER_NOT_FOUND',
  'SERVER_FULL',
]);

/** true khi `code` đi nhánh mặc định `INTERNAL` (GameSocket tăng `internalAttempts` trước khi gọi policy). */
export const countsAsInternal = (code: string): boolean => !EXPLICIT_CODES.has(code);

export interface ConnectErrorContext {
  /** Đã refresh-rồi-nối-lại một lần vì `AUTH_*` kể từ `session:welcome` gần nhất. */
  authRetryUsed: boolean;
  /** Số lần thất bại kiểu `INTERNAL` liên tiếp, ĐÃ tính cả lần đang xử lý. */
  internalAttempts: number;
  random: () => number;
}

export function connectErrorAction(
  data: { code: string; retryAfterMs?: number },
  ctx: ConnectErrorContext,
): ConnectErrorAction {
  switch (data.code) {
    case 'PROTOCOL_MISMATCH':
      return { kind: 'reload-for-version' };
    case 'AUTH_EXPIRED':
    case 'AUTH_INVALID':
      return ctx.authRetryUsed ? { kind: 'auth-lost' } : { kind: 'refresh-then-connect' };
    case 'RATE_LIMITED': {
      const base = data.retryAfterMs ?? RECONNECT_DELAY_MS;
      return { kind: 'retry-after', delayMs: Math.round(base + ctx.random() * RATE_LIMIT_JITTER_MS) };
    }
    case 'ACCOUNT_BANNED':
      return { kind: 'exit', exit: { kind: 'banned' } };
    case 'MAINTENANCE':
      return { kind: 'exit', exit: { kind: 'maintenance' } };
    case 'CHARACTER_NOT_FOUND':
      return { kind: 'exit', exit: { kind: 'character-select', notice: 'GAME_CHARACTER_MISSING' } };
    case 'SERVER_FULL':
      return { kind: 'exit', exit: { kind: 'character-select', notice: 'GAME_SERVER_FULL' } };
    default: // 'INTERNAL' và mọi mã lạ
      return ctx.internalAttempts < INTERNAL_MAX_ATTEMPTS
        ? { kind: 'retry-backoff' }
        : { kind: 'exit', exit: { kind: 'server-error' } };
  }
}

/**
 * Bộ đếm thất bại kết nối của GameSocket, đặt lại ở mỗi `session:welcome` và khi bấm Thử lại: đã refresh vì `AUTH_*`
 * chưa, số lần kiểu `INTERNAL` liên tiếp, lần kết nối kế có phải ép refresh không, lý do kick gần nhất.
 */
export class ConnectFailureState {
  authRetryUsed = false;
  forceRefresh = false;
  internalAttempts = 0;
  lastKick: string | null = null;

  reset(): void {
    this.authRetryUsed = false;
    this.forceRefresh = false;
    this.internalAttempts = 0;
    this.lastKick = null;
  }

  /** Ghi nhận một `connect_error` (hoặc watchdog, như `INTERNAL`) rồi trả hành động. */
  decide(data: { code: string; retryAfterMs?: number }, random: () => number): ConnectErrorAction {
    if (countsAsInternal(data.code)) this.internalAttempts += 1;
    const action = connectErrorAction(data, {
      authRetryUsed: this.authRetryUsed,
      internalAttempts: this.internalAttempts,
      random,
    });
    if (action.kind === 'refresh-then-connect') {
      this.authRetryUsed = true;
      this.forceRefresh = true;
    }
    return action;
  }
}
