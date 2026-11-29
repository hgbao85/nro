// Khoá tạm đăng nhập theo tài khoản (D-13, D-44, A-180; DATABASE.md mục 10.1; PROTOCOL.md mục 10.2, 10.5):
// - Mỗi lần thử được GIỮ CHỖ trước khi băm argon2id (script Lua nguyên tử, login-attempt.lua.ts): đang khoá → 429 với
//   thời gian khoá còn lại; (số lần sai trong cửa sổ + số lần thử đang verify) đã bằng LOGIN_MAX_FAILS → 429 ngay với
//   `Retry-After` ngắn (LOGIN_BUSY_RETRY_AFTER_SEC), không verify. Vì vậy một loạt request song song chỉ được kiểm tối
//   đa LOGIN_MAX_FAILS mật khẩu, và lần thử đúng không bao giờ bị tính vào số lần sai.
// - Sai → trả chỗ, `auth:fail:acc:{accountId}` tăng 1 trong cửa sổ CỐ ĐỊNH LOGIN_FAIL_WINDOW_MIN tính từ lần sai đầu;
//   lần sai thứ LOGIN_MAX_FAILS → `auth:lock:acc:{accountId}` trong LOGIN_LOCK_MIN phút, bộ đếm sai được xoá.
// - Đúng → trả chỗ, xoá bộ đếm sai (D-13). Verify ném lỗi → chỉ trả chỗ.
// - Verify xong quá LOGIN_VERIFY_DEADLINE_MS sau lúc giữ chỗ (hàng đợi băm quá tải) → bỏ kết quả (503), không chạy
//   script nào: chỗ tự hết hạn sau LOGIN_ATTEMPT_HOLD_MS, nên giới hạn LOGIN_MAX_FAILS lần kiểm mỗi cửa sổ không phụ
//   thuộc độ trễ verify.
// - Tên/email không tồn tại dùng khoá giả lập `auth:{fail|lock|try}:acc:nx:{sha256(loginKey)}` y như tài khoản thật,
//   để khoá không thành kênh dò tài khoản. Khoá chỉ chặn POST /api/auth/login (không chặn refresh, D-44).
// Redis lỗi → 503 SERVICE_UNAVAILABLE (fail-closed, A-51).
import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { RedisService } from '../../infra/redis/redis.service';
import {
  parseReserveReply,
  parseSettleReply,
  RECORD_FAILURE_LUA,
  RECORD_SUCCESS_LUA,
  RELEASE_ATTEMPT_LUA,
  RESERVE_ATTEMPT_LUA,
} from './login-attempt.lua';
import { sha256Hex } from './refresh-token';

/** `Retry-After` khi bị chặn vì các lần thử song song khác còn đang verify (chưa có khoá, A-180). */
export const LOGIN_BUSY_RETRY_AFTER_SEC = 2;
/** TTL của bộ đếm lần thử đang verify, làm mới mỗi lần giữ chỗ: chỗ bị bỏ quên (tiến trình chết, Redis lỗi lúc trả) tự mất. */
export const LOGIN_ATTEMPT_HOLD_MS = 30_000;
/**
 * Hạn của một lần thử đã giữ chỗ, tính từ ngay trước khi gửi script giữ chỗ (đồng hồ đơn điệu). Ngắn hơn TTL giữ chỗ
 * 10 s (độ trễ từ lúc kiểm hạn tới lúc Redis chạy script): mọi chỗ được trả khi key còn chứa nó, không bao giờ trừ nhầm
 * vào bộ đếm của loạt giữ chỗ sau.
 */
export const LOGIN_VERIFY_DEADLINE_MS = 20_000;

export type LockoutSubject = { kind: 'account'; accountId: string } | { kind: 'unknown'; loginKey: string };

export interface LockoutPolicy {
  maxFails: number;
  failWindowSec: number;
  lockSec: number;
}

export interface LockoutKeys {
  fail: string;
  lock: string;
  /** Số lần thử đã giữ chỗ và còn đang verify. */
  attempts: string;
}

/** Một lần thử đã giữ chỗ: PHẢI kết thúc bằng đúng một lần `settle` hoặc `releaseAttempt`. */
export interface AttemptTicket {
  readonly subject: LockoutSubject;
  /** `performance.now()` ngay trước khi gửi script giữ chỗ (trước lúc Redis đặt TTL giữ chỗ). */
  readonly startedMs: number;
}

/** Kết quả giữ chỗ: bị chặn (429 + Retry-After) hoặc được verify mật khẩu. */
export type AttemptReservation =
  { kind: 'blocked'; retryAfterSec: number } | { kind: 'reserved'; ticket: AttemptTicket };

/**
 * Kết quả ghi nhận một lần thử: `failure` (401; `lockedNow` khi lần sai này vừa đặt khoá), `success`, `locked` (khoá đã
 * có sẵn lúc ghi nhận — không xảy ra khi bất biến giữ chỗ còn đúng — 429 cho cả đúng lẫn sai), `expired` (verify quá
 * LOGIN_VERIFY_DEADLINE_MS: kết quả bị bỏ, 503).
 */
export type AttemptOutcome =
  | { kind: 'success' }
  | { kind: 'failure'; failCount: number; lockedNow: boolean }
  | { kind: 'locked'; retryAfterSec: number }
  | { kind: 'expired' };

export const lockoutPolicyOf = (
  config: Pick<AppConfig, 'LOGIN_MAX_FAILS' | 'LOGIN_FAIL_WINDOW_MIN' | 'LOGIN_LOCK_MIN'>,
): LockoutPolicy => ({
  maxFails: config.LOGIN_MAX_FAILS,
  failWindowSec: config.LOGIN_FAIL_WINDOW_MIN * 60,
  lockSec: config.LOGIN_LOCK_MIN * 60,
});

export function lockoutKeys(subject: LockoutSubject): LockoutKeys {
  const suffix = subject.kind === 'account' ? subject.accountId : `nx:${sha256Hex(subject.loginKey)}`;
  return { fail: `auth:fail:acc:${suffix}`, lock: `auth:lock:acc:${suffix}`, attempts: `auth:try:acc:${suffix}` };
}

/** PTTL (ms) → giây còn lại của khoá: -2 (không có key) → 0; -1 (không TTL, không nên xảy ra) → cả thời gian khoá. */
export function lockRemainingSec(pttlMs: number, policy: LockoutPolicy): number {
  if (pttlMs === -2 || pttlMs === 0) return 0;
  if (pttlMs < 0) return policy.lockSec;
  return Math.max(1, Math.ceil(pttlMs / 1000));
}

@Injectable()
export class LoginLockoutService {
  private readonly logger = new Logger('LoginLockoutService');
  readonly policy: LockoutPolicy;

  constructor(
    private readonly redis: RedisService,
    @InjectConfig() config: AppConfig,
  ) {
    this.policy = lockoutPolicyOf(config);
  }

  /** Số giây còn bị khoá (≥ 1), hoặc 0 nếu không khoá. Chỉ đọc, không giữ chỗ. */
  async lockedForSec(subject: LockoutSubject): Promise<number> {
    const { lock } = lockoutKeys(subject);
    const pttl = await this.run(() => this.redis.client.pttl(lock));
    return lockRemainingSec(pttl, this.policy);
  }

  /** Giữ chỗ một lần thử trước khi verify mật khẩu. */
  async reserveAttempt(subject: LockoutSubject): Promise<AttemptReservation> {
    const startedMs = performance.now();
    const reply = parseReserveReply(
      await this.script(RESERVE_ATTEMPT_LUA, subject, this.policy.maxFails, LOGIN_ATTEMPT_HOLD_MS),
    );
    if (reply.kind === 'locked') return { kind: 'blocked', retryAfterSec: lockRemainingSec(reply.pttlMs, this.policy) };
    if (reply.kind === 'busy') return { kind: 'blocked', retryAfterSec: LOGIN_BUSY_RETRY_AFTER_SEC };
    return { kind: 'reserved', ticket: { subject, startedMs } };
  }

  /** Ghi nhận kết quả verify của lần thử đã giữ chỗ: sai → đếm (lần thứ LOGIN_MAX_FAILS đặt khoá); đúng → xoá bộ đếm sai. */
  async settle(ticket: AttemptTicket, correct: boolean): Promise<AttemptOutcome> {
    if (this.overdue(ticket)) return { kind: 'expired' };
    const { failWindowSec, maxFails, lockSec } = this.policy;
    const reply = parseSettleReply(
      correct
        ? await this.script(RECORD_SUCCESS_LUA, ticket.subject)
        : await this.script(RECORD_FAILURE_LUA, ticket.subject, failWindowSec, maxFails, lockSec),
    );
    if (reply.kind === 'locked') {
      this.logger.warn({ msg: 'auth.lockout.locked_while_verifying' });
      return { kind: 'locked', retryAfterSec: lockRemainingSec(reply.pttlMs, this.policy) };
    }
    return correct ? { kind: 'success' } : { kind: 'failure', failCount: reply.failCount, lockedNow: reply.lockedNow };
  }

  /** Lần thử đã giữ chỗ dừng giữa chừng: trả chỗ (quá hạn thì để chỗ tự hết hạn). Không bao giờ throw. */
  async releaseAttempt(ticket: AttemptTicket): Promise<void> {
    if (this.overdue(ticket)) return;
    try {
      await this.script(RELEASE_ATTEMPT_LUA, ticket.subject);
    } catch {
      // đã log trong run(); chỗ tự hết hạn sau LOGIN_ATTEMPT_HOLD_MS
    }
  }

  /** Xoá cả bộ đếm sai và khoá (sau khi đặt lại mật khẩu thành công). Chỗ của lần thử đang verify tự được trả. */
  async clear(subject: LockoutSubject): Promise<void> {
    const keys = lockoutKeys(subject);
    await this.run(() => this.redis.client.del(keys.fail, keys.lock));
  }

  /** Quá hạn giữ chỗ: key `auth:try` có thể đã hết hạn và chứa chỗ của loạt sau, nên không được đụng tới nó nữa. */
  private overdue(ticket: AttemptTicket): boolean {
    const elapsedMs = performance.now() - ticket.startedMs;
    if (elapsedMs <= LOGIN_VERIFY_DEADLINE_MS) return false;
    this.logger.warn({ msg: 'auth.lockout.verify_overdue', elapsedMs: Math.round(elapsedMs) });
    return true;
  }

  private script(lua: string, subject: LockoutSubject, ...args: number[]): Promise<unknown> {
    const keys = lockoutKeys(subject);
    return this.run(() =>
      this.redis.client.eval(lua, 3, keys.fail, keys.lock, keys.attempts, ...args.map((a) => String(a))),
    );
  }

  private async run<T>(op: () => Promise<T>): Promise<T> {
    if (!this.redis.isReady) throw AppError.serviceUnavailable();
    try {
      return await op();
    } catch (err) {
      this.logger.warn({ msg: 'auth.lockout.redis_error', error: describeError(err) });
      throw AppError.serviceUnavailable();
    }
  }
}
