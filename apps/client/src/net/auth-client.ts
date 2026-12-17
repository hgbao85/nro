// Quản lý access token của tab (PROTOCOL.md mục 2.4, 10.5; ARCHITECTURE.md mục 7.a; A-48, D-12, D-27, D-43):
// - token chỉ nằm trong RAM (session-store), cookie `dw_rt` HttpOnly do trình duyệt tự gửi;
// - refresh single-flight trong tab + Web Lock `dw-auth-refresh` giữa các tab (server không có khoảng ân hạn);
// - refresh KHÔNG có hạn phía client (QA-P1-14): huỷ ở client không dừng server xoay token, còn gửi lại cookie cũ thì
//   D-43 coi là dùng lại và thu hồi cả phiên. Request đang chạy (và Web Lock) giữ tới khi có phản hồi hoặc trình duyệt
//   báo lỗi mạng; mọi người gọi (REST, Boot, hẹn giờ, socket) dùng chung nó, nên cookie không bao giờ bị gửi hai lần.
//   Vì không có hạn, phản hồi có thể tới sau khi phiên của tab đã đổi (đăng xuất, đăng nhập lại): kết quả đó là "cũ"
//   (`stale`), không xoá hay ghi đè phiên hiện tại, không đổi màn. Đăng nhập, đăng ký, đăng xuất chờ refresh đang chạy
//   và Web Lock tối đa 15 s (`runExclusive`); quá hạn báo NETWORK, không gửi;
// - refresh chủ động trước khi token hết hạn 60 s; refresh trả tài khoản khác `tabAccountId` → bỏ token (D-27).
import { ACCESS_TOKEN_TTL_SEC, AUTH_REFRESH_LOCK_NAME, type AuthResponse } from '@dw/shared';
import type { SessionStore } from '../state/session-store';
import {
  ApiRequestError,
  isSuccess,
  REQUEST_TIMEOUT_MS,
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

/** Mã refresh làm mất phiên của tab: xoá token trong RAM ngay (nếu phiên của tab chưa đổi trong lúc chờ). */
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
    /** Refresh của phiên cũ (phiên của tab đã đổi trong lúc chờ): người gọi bỏ qua, không đổi màn. */
    readonly stale = false,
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

  /**
   * Chạy `task` (POST đăng nhập, đăng ký, đăng xuất) sau lần refresh đang chạy trong tab và trong Web Lock refresh
   * (QA-P1-14): cookie gửi đi là cookie mới nhất, không phản hồi refresh nào ghi cookie sau phản hồi của `task`. Chờ
   * refresh và khoá tối đa `REQUEST_TIMEOUT_MS` (refresh không có hạn, có thể treo ở tab này hoặc tab khác): quá hạn
   * thì `ApiRequestError` NETWORK và `task` không chạy (người dùng bấm lại). `task` đã chạy thì theo hạn riêng của nó.
   * `task` không được gọi refresh (Web Lock không vào lại được).
   */
  async runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), REQUEST_TIMEOUT_MS);
    const expired = new Promise<void>((resolve) => {
      deadline.signal.addEventListener('abort', () => resolve(), { once: true });
    });
    let started = false;
    try {
      while (this.inflight !== null && !deadline.signal.aborted) {
        await Promise.race([this.inflight.catch(() => undefined), expired]);
      }
      if (deadline.signal.aborted) throw new ApiRequestError('NETWORK', 0);
      const run = (): Promise<T> => {
        started = true;
        clearTimeout(timer);
        return task();
      };
      return await this.runWithLock(AUTH_REFRESH_LOCK_NAME, run, { signal: deadline.signal });
    } catch (err) {
      if (!started) throw new ApiRequestError('NETWORK', 0); // hết hạn chờ (hoặc khoá lỗi): chưa gửi gì
      throw err;
    } finally {
      clearTimeout(timer);
    }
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
    let auth: AuthResponse | null;
    try {
      // Phiên đã đổi trong lúc chờ khoá (đăng xuất ở tab này): không gửi cookie nữa.
      auth = await this.runWithLock(AUTH_REFRESH_LOCK_NAME, () =>
        this.generation === startGeneration ? this.requestRefresh(hadSession) : Promise.resolve(null),
      );
    } catch (err) {
      if (this.generation !== startGeneration) return this.staleResult(err);
      if (err instanceof AuthRefreshError && SESSION_ENDING_REFRESH_CODES.has(err.code)) this.clearAccessToken();
      throw err;
    }
    if (auth === null || this.generation !== startGeneration) return this.staleResult(null);
    const { tabAccountId } = this.deps.sessionStore.getState();
    if (tabAccountId !== null && auth.account.id !== tabAccountId) {
      this.clearAccessToken(); // bỏ access token vừa nhận, không gọi logout: cookie thuộc tài khoản kia (D-27)
      throw new AuthRefreshError('ACCOUNT_CHANGED', 200, null, true);
    }
    this.storeSession(auth);
    return auth.accessToken;
  }

  /** Phiên đã đổi trong lúc chờ (đăng xuất hoặc đăng nhập lại ở tab này): không xoá, không ghi đè phiên hiện tại. */
  private staleResult(err: unknown): string {
    const current = this.deps.sessionStore.getState().accessToken;
    if (current !== null) return current;
    const e = err instanceof AuthRefreshError ? err : null;
    throw new AuthRefreshError(e?.code ?? 'REFRESH_INVALID', e?.status ?? 401, e?.retryAfterSec ?? null, false, true);
  }

  private async requestRefresh(hadSession: boolean): Promise<AuthResponse> {
    let res: HttpResponse;
    try {
      // `null`: không hẹn huỷ (đầu file). Lỗi mạng thật vẫn là NETWORK (tạm thời, thử lại có backoff); nếu server đã
      // xoay mà phản hồi mất thì lần sau nhận 401 REFRESH_INVALID và về Đăng nhập (PROTOCOL.md mục 10.5).
      res = await sendRequest(this.deps.fetchFn, { method: 'POST', path: REFRESH_PATH }, null);
    } catch {
      throw new AuthRefreshError('NETWORK', 0, null, hadSession);
    }
    if (!isSuccess(res)) {
      const error = toApiRequestError(res);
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
      if (error.stale) return; // refresh của phiên cũ: phiên hiện tại tự hẹn giờ riêng
      const branch = this.deps.onBackgroundFailure?.(error) ?? 'transient';
      // Lỗi tạm thời (503 SERVICE_UNAVAILABLE, 429, 500, mạng): giữ phiên, thử lại có backoff, không đăng xuất.
      if (branch === 'transient' && generation === this.generation) {
        this.schedule(this.retryDelayMs);
        this.retryDelayMs = Math.min(this.retryDelayMs * 2, BACKGROUND_RETRY_MAX_MS);
      }
    });
  }
}
