// Quản lý access token của tab (PROTOCOL.md mục 2.4, 10.5; ARCHITECTURE.md mục 7.a; A-48, D-12, D-27, D-43):
// - token chỉ nằm trong RAM (session-store), cookie `dw_rt` HttpOnly do trình duyệt tự gửi;
// - refresh single-flight trong tab + Web Lock `dw-auth-refresh` giữa các tab (server không có khoảng ân hạn);
// - refresh chủ động trước khi token hết hạn 60 s; refresh trả tài khoản khác `tabAccountId` → bỏ token (D-27).
import { ACCESS_TOKEN_TTL_SEC, AUTH_REFRESH_LOCK_NAME, type AuthResponse } from '@dw/shared';
import type { SessionStore } from '../state/session-store';
import {
  isSuccess,
  sendRequest,
  toApiRequestError,
  type ClientErrorCode,
  type FetchFn,
  type HttpResponse,
} from './http';
import { readTokenExpiryMs, readTokenLifetimeMs } from './jwt';
import { readAuthResponse } from './response-guards';
import { browserLockRunner, type LockRunner } from './web-lock';

export const REFRESH_PATH = '/api/auth/refresh';
export const PROACTIVE_REFRESH_LEAD_MS = 60_000; // refresh trước khi hết hạn 60 s (ARCHITECTURE.md mục 7.a)
const MIN_PROACTIVE_DELAY_MS = 1_000;
const TOKEN_SAFETY_MARGIN_MS = 2_000; // bù thời gian truyền phản hồi
export const BACKGROUND_RETRY_BASE_MS = 5_000;
export const BACKGROUND_RETRY_MAX_MS = 60_000;

/** `ACCOUNT_CHANGED`: refresh thành công nhưng của tài khoản khác tài khoản của tab (D-27), chỉ có ở client. */
export type RefreshFailureCode = ClientErrorCode | 'ACCOUNT_CHANGED';

/** Mã refresh làm mất phiên của tab: xoá token trong RAM ngay. */
export const SESSION_ENDING_REFRESH_CODES: ReadonlySet<RefreshFailureCode> = new Set<RefreshFailureCode>([
  'REFRESH_INVALID',
  'ACCOUNT_BANNED',
  'ACCOUNT_CHANGED',
]);

export class AuthRefreshError extends Error {
  constructor(
    readonly code: RefreshFailureCode,
    readonly status: number,
    readonly retryAfterSec: number | null,
    /** Tab đã có phiên trước lần refresh này (phân biệt "chưa đăng nhập" với "mất phiên"). */
    readonly hadSession: boolean,
  ) {
    super(code);
    this.name = 'AuthRefreshError';
  }
}

/** Nhánh xử lý refresh lỗi (PROTOCOL.md mục 2.4); phân loại ở refresh-failure.ts. */
export type RefreshFailureBranch = 'logged-out' | 'banned' | 'account-changed' | 'maintenance' | 'transient';
export type BackgroundFailureHandler = (error: AuthRefreshError) => RefreshFailureBranch;
type TimerHandle = ReturnType<typeof setTimeout>;

export interface AuthClientDeps {
  fetchFn: FetchFn;
  sessionStore: SessionStore;
  runWithLock?: LockRunner;
  now?: () => number;
  /** Refresh chủ động (hẹn giờ) lỗi: phân nhánh theo mã; trả 'transient' thì thử lại có backoff. */
  onBackgroundFailure?: BackgroundFailureHandler;
}

export interface GetAccessTokenOptions {
  /** Token còn sống ít hơn mức này thì refresh trước (PROTOCOL.md mục 2.4: socket dùng 30 000). */
  minValidityMs?: number;
}

export class AuthClient {
  private inflight: Promise<string> | null = null;
  private timer: TimerHandle | null = null;
  private retryDelayMs = BACKGROUND_RETRY_BASE_MS;
  /** Tăng mỗi khi phiên được đặt hoặc xoá: kết quả refresh của phiên cũ bị bỏ. */
  private generation = 0;
  private readonly runWithLock: LockRunner;
  private readonly now: () => number;

  constructor(private readonly deps: AuthClientDeps) {
    this.runWithLock = deps.runWithLock ?? browserLockRunner;
    this.now = deps.now ?? (() => Date.now());
    // Phiên bị xoá từ nơi khác (resetClientState): huỷ hẹn giờ để không tự đăng nhập lại.
    deps.sessionStore.subscribe((state, prev) => {
      if (state.tabAccountId === null && prev.tabAccountId !== null) this.forgetSession();
    });
  }

  /** Đăng nhập hoặc đăng ký thành công trên chính tab này: tài khoản của tab là tài khoản vừa đăng nhập. */
  acceptAuthResponse(auth: AuthResponse): void {
    this.generation += 1;
    this.storeSession(auth);
  }

  /** Access token còn hiệu lực ít nhất `minValidityMs`; thiếu thì refresh. Lỗi → `AuthRefreshError`. */
  getAccessToken(options: GetAccessTokenOptions = {}): Promise<string> {
    const { accessToken, accessTokenExpiresAt } = this.deps.sessionStore.getState();
    const minValidityMs = options.minValidityMs ?? 0;
    if (accessToken !== null && accessTokenExpiresAt !== null && accessTokenExpiresAt - this.now() >= minValidityMs) {
      return Promise.resolve(accessToken);
    }
    return this.refresh();
  }

  /** Một request bị 401 với `rejectedToken`: dùng chung lần refresh đang chạy, hoặc token mới hơn đã có. */
  refreshAfterRejection(rejectedToken: string): Promise<string> {
    if (this.inflight !== null) return this.inflight;
    const current = this.deps.sessionStore.getState().accessToken;
    if (current !== null && current !== rejectedToken) return Promise.resolve(current);
    return this.refresh();
  }

  /** POST /api/auth/refresh, single-flight: mọi lời gọi đồng thời trong tab dùng chung một request. */
  refresh(): Promise<string> {
    if (this.inflight !== null) return this.inflight;
    const run = (async () => {
      try {
        return await this.runRefresh();
      } finally {
        this.inflight = null;
      }
    })();
    this.inflight = run;
    return run;
  }

  /** Xoá token và phiên trong RAM (mất phiên, đăng xuất). Không gọi /api/auth/logout. */
  clearAccessToken(): void {
    this.forgetSession();
    this.deps.sessionStore.getState().clearSession();
  }

  private forgetSession(): void {
    this.generation += 1;
    this.cancelTimer();
    this.retryDelayMs = BACKGROUND_RETRY_BASE_MS;
  }

  private async runRefresh(): Promise<string> {
    const startGeneration = this.generation;
    const hadSession = this.deps.sessionStore.getState().tabAccountId !== null;
    const auth = await this.runWithLock(AUTH_REFRESH_LOCK_NAME, () => this.requestRefresh(hadSession));
    if (this.generation !== startGeneration) {
      // Phiên đã đổi trong lúc chờ (đăng xuất hoặc đăng nhập lại ở tab này): không ghi đè.
      const current = this.deps.sessionStore.getState().accessToken;
      if (current !== null) return current;
      throw new AuthRefreshError('REFRESH_INVALID', 401, null, false);
    }
    const { tabAccountId } = this.deps.sessionStore.getState();
    if (tabAccountId !== null && auth.account.id !== tabAccountId) {
      this.clearAccessToken(); // bỏ access token vừa nhận, không gọi logout: cookie thuộc tài khoản kia (D-27)
      throw new AuthRefreshError('ACCOUNT_CHANGED', 200, null, true);
    }
    this.storeSession(auth);
    return auth.accessToken;
  }

  private async requestRefresh(hadSession: boolean): Promise<AuthResponse> {
    let res: HttpResponse;
    try {
      res = await sendRequest(this.deps.fetchFn, { method: 'POST', path: REFRESH_PATH });
    } catch {
      throw new AuthRefreshError('NETWORK', 0, null, hadSession);
    }
    if (!isSuccess(res)) {
      const error = toApiRequestError(res);
      if (SESSION_ENDING_REFRESH_CODES.has(error.code)) this.clearAccessToken();
      throw new AuthRefreshError(error.code, error.status, error.retryAfterSec, hadSession);
    }
    const auth = readAuthResponse(res.body);
    if (auth === null) throw new AuthRefreshError('BAD_RESPONSE', res.status, null, hadSession);
    return auth;
  }

  private storeSession(auth: AuthResponse): void {
    const now = this.now();
    const lifetime = readTokenLifetimeMs(auth.accessToken);
    let expiresAt: number;
    if (lifetime !== null) expiresAt = now + lifetime - Math.min(TOKEN_SAFETY_MARGIN_MS, lifetime * 0.1);
    else expiresAt = readTokenExpiryMs(auth.accessToken) ?? now + ACCESS_TOKEN_TTL_SEC * 1000;
    this.deps.sessionStore.getState().setSession(auth.accessToken, auth.account, expiresAt);
    this.retryDelayMs = BACKGROUND_RETRY_BASE_MS;
    const remaining = expiresAt - now;
    this.schedule(Math.max(remaining - PROACTIVE_REFRESH_LEAD_MS, remaining * 0.75, MIN_PROACTIVE_DELAY_MS));
  }

  private schedule(delayMs: number): void {
    this.cancelTimer();
    this.timer = setTimeout(() => this.runBackgroundRefresh(), delayMs);
  }

  private cancelTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private runBackgroundRefresh(): void {
    this.timer = null;
    const generation = this.generation;
    this.refresh().catch((err: unknown) => {
      const error = err instanceof AuthRefreshError ? err : new AuthRefreshError('NETWORK', 0, null, true);
      const branch = this.deps.onBackgroundFailure?.(error) ?? 'transient';
      // Lỗi tạm thời (503 SERVICE_UNAVAILABLE, 429, 500, mạng): giữ phiên, thử lại có backoff, không đăng xuất.
      if (branch === 'transient' && generation === this.generation) {
        this.schedule(this.retryDelayMs);
        this.retryDelayMs = Math.min(this.retryDelayMs * 2, BACKGROUND_RETRY_MAX_MS);
      }
    });
  }
}
