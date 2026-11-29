// Wrapper fetch cho REST (ARCHITECTURE.md mục 6, PROTOCOL.md mục 10): URL tương đối `/api/...`, gửi cookie, Bearer
// lấy từ RAM qua AuthClient. 401 AUTH_EXPIRED/AUTH_INVALID → refresh (một lần dùng chung cho mọi 401 đồng thời) rồi
// gọi lại request gốc đúng 1 lần. Refresh lỗi → phân nhánh theo mã (refresh-failure.ts); lỗi tạm thời không đăng xuất.
import type { AuthClient, RefreshFailureBranch } from './auth-client';
import { AuthRefreshError } from './auth-client';
import {
  ApiRequestError,
  isSuccess,
  readErrorCode,
  sendRequest,
  toApiRequestError,
  type FetchFn,
  type HttpMethod,
  type HttpResponse,
} from './http';

/** Token gửi kèm REST phải còn sống ít nhất chừng này, không thì refresh trước. */
export const REST_MIN_TOKEN_VALIDITY_MS = 5_000;

/** `required`: cần Bearer (tự refresh); `optional`: gửi token đang có nếu có, không refresh (logout); `none`: public. */
export type AuthMode = 'required' | 'optional' | 'none';

export interface ApiRequestOptions {
  method: HttpMethod;
  path: string;
  body?: unknown;
  auth?: AuthMode;
}

export interface ApiClientDeps {
  fetchFn: FetchFn;
  auth: AuthClient;
  /** Refresh lỗi: đổi màn theo mã và trả nhánh (`handleRefreshFailure`). */
  onRefreshFailure: (err: unknown) => RefreshFailureBranch;
  currentToken: () => string | null;
}

const isAuthRejection = (res: HttpResponse): boolean => {
  if (res.status !== 401) return false;
  const code = readErrorCode(res.body);
  return code === 'AUTH_EXPIRED' || code === 'AUTH_INVALID';
};

export class ApiClient {
  constructor(private readonly deps: ApiClientDeps) {}

  /** Trả phản hồi 2xx; mọi lỗi → `ApiRequestError` (đã đổi màn thì `handled = true`). */
  async request(options: ApiRequestOptions): Promise<HttpResponse> {
    const mode = options.auth ?? 'none';
    if (mode === 'none') return this.expectSuccess(await this.send(options, null));
    if (mode === 'optional') return this.expectSuccess(await this.send(options, this.deps.currentToken()));

    const token = await this.withToken(() =>
      this.deps.auth.getAccessToken({ minValidityMs: REST_MIN_TOKEN_VALIDITY_MS }),
    );
    const first = await this.send(options, token);
    if (!isAuthRejection(first)) return this.expectSuccess(first);

    const fresh = await this.withToken(() => this.deps.auth.refreshAfterRejection(token));
    const second = await this.send(options, fresh);
    if (isAuthRejection(second)) throw this.sessionRejected(second);
    return this.expectSuccess(second);
  }

  private send(options: ApiRequestOptions, token: string | null): Promise<HttpResponse> {
    return sendRequest(this.deps.fetchFn, { method: options.method, path: options.path, body: options.body, token });
  }

  private expectSuccess(res: HttpResponse): HttpResponse {
    if (isSuccess(res)) return res;
    throw toApiRequestError(res);
  }

  private async withToken(get: () => Promise<string>): Promise<string> {
    try {
      return await get();
    } catch (err) {
      const branch = this.deps.onRefreshFailure(err);
      const refreshError = err instanceof AuthRefreshError ? err : null;
      const code = refreshError?.code ?? 'NETWORK';
      throw new ApiRequestError(
        code === 'ACCOUNT_CHANGED' ? 'REFRESH_INVALID' : code,
        refreshError?.status ?? 0,
        null,
        refreshError?.retryAfterSec ?? null,
        branch !== 'transient',
      );
    }
  }

  /** Token mới vẫn bị từ chối (phiên đã thu hồi): xử lý như mất phiên (ARCHITECTURE.md mục 13.4, dòng AUTH_INVALID). */
  private sessionRejected(res: HttpResponse): ApiRequestError {
    this.deps.auth.clearAccessToken();
    this.deps.onRefreshFailure(new AuthRefreshError('REFRESH_INVALID', 401, null, true));
    const error = toApiRequestError(res);
    return new ApiRequestError(error.code, error.status, null, null, true);
  }
}
