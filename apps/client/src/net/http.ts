// Lớp fetch thấp nhất của REST (PROTOCOL.md mục 10.1, 10.2): URL tương đối `/api/...` cùng origin (proxy Vite khi dev),
// gửi cookie (`credentials: 'include'`), parse phong bì lỗi `{ error: { code, message, details? } }` thành mã để client
// tự dịch (CLAUDE.md: server trả mã lỗi, client dịch). Không đọc `error.message` của server để hiển thị.
import { ApiErrorCode } from '@dw/shared';

/** Mã lỗi phía client: mã REST của server, `NETWORK` (không gọi được server) hoặc `BAD_RESPONSE` (phản hồi lạ). */
export type ClientErrorCode = ApiErrorCode | 'NETWORK' | 'BAD_RESPONSE';
export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export class ApiRequestError extends Error {
  constructor(
    readonly code: ClientErrorCode,
    /** Mã HTTP; 0 khi lỗi mạng. */
    readonly status: number,
    /** `details.fields` của server: chỉ dùng tên trường, không hiển thị nguyên văn. */
    readonly fields: FieldErrors | null = null,
    readonly retryAfterSec: number | null = null,
    /** true khi lỗi đã được xử lý bằng cách đổi màn (mất phiên, bị cấm, bảo trì): UI không báo thêm. */
    readonly handled = false,
  ) {
    super(code);
    this.name = 'ApiRequestError';
  }
}

export type FetchFn = (input: string, init: RequestInit) => Promise<Response>;
export type HttpMethod = 'GET' | 'POST' | 'DELETE';

export interface HttpRequest {
  method: HttpMethod;
  path: string; // luôn bắt đầu bằng /api/
  body?: unknown;
  token?: string | null;
}

export interface HttpResponse {
  status: number;
  body: unknown; // null khi 204 hoặc không phải JSON
  retryAfterSec: number | null;
}

/** Hạn mặc định của một request REST. `POST /api/auth/refresh` không có hạn phía client (auth-client.ts, QA-P1-14). */
export const REQUEST_TIMEOUT_MS = 15_000;

const API_ERROR_CODES: ReadonlySet<string> = new Set(Object.values(ApiErrorCode));
const isApiErrorCode = (value: unknown): value is ApiErrorCode =>
  typeof value === 'string' && API_ERROR_CODES.has(value);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readFields(details: unknown): FieldErrors | null {
  if (!isRecord(details) || !isRecord(details.fields)) return null;
  const out: Record<string, readonly string[]> = {};
  for (const [field, messages] of Object.entries(details.fields)) {
    if (Array.isArray(messages)) out[field] = messages.filter((m): m is string => typeof m === 'string');
  }
  return out;
}

function parseRetryAfter(header: string | null): number | null {
  if (header === null) return null;
  const seconds = Number.parseInt(header, 10);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

async function readJson(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) return null;
  try {
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

/**
 * Gửi một request; lỗi mạng hoặc quá `timeoutMs` → ném `ApiRequestError('NETWORK')`. Không ném theo mã HTTP.
 * `timeoutMs = null`: không gắn tín hiệu huỷ, request chỉ kết thúc khi có phản hồi hoặc trình duyệt báo lỗi mạng.
 */
export async function sendRequest(
  fetchFn: FetchFn,
  req: HttpRequest,
  timeoutMs: number | null = REQUEST_TIMEOUT_MS,
): Promise<HttpResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (req.body !== undefined) headers['Content-Type'] = 'application/json';
  if (req.token) headers.Authorization = `Bearer ${req.token}`;
  let signal: AbortSignal | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (timeoutMs !== null) {
    const controller = new AbortController();
    signal = controller.signal;
    timer = setTimeout(() => controller.abort(), timeoutMs);
  }
  try {
    const res = await fetchFn(req.path, {
      method: req.method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      ...(signal !== null ? { signal } : {}),
      ...(req.body !== undefined ? { body: JSON.stringify(req.body) } : {}),
    });
    const body = await readJson(res);
    return { status: res.status, body, retryAfterSec: parseRetryAfter(res.headers.get('retry-after')) };
  } catch {
    throw new ApiRequestError('NETWORK', 0);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export const isSuccess = (res: HttpResponse): boolean => res.status >= 200 && res.status < 300;

/** Mã lỗi của phong bì; null khi body không phải phong bì lỗi hợp lệ. */
export function readErrorCode(body: unknown): ApiErrorCode | null {
  if (!isRecord(body) || !isRecord(body.error)) return null;
  return isApiErrorCode(body.error.code) ? body.error.code : null;
}

/** Chuyển phản hồi không thành công thành lỗi có mã. */
export function toApiRequestError(res: HttpResponse): ApiRequestError {
  const code = readErrorCode(res.body);
  if (code !== null) {
    const details = isRecord(res.body) && isRecord(res.body.error) ? res.body.error.details : undefined;
    return new ApiRequestError(code, res.status, readFields(details), res.retryAfterSec);
  }
  // Không có phong bì: proxy không tới được server (dev trả 500 rỗng) hoặc lỗi hạ tầng phía trước server.
  return new ApiRequestError(res.status >= 500 ? 'NETWORK' : 'BAD_RESPONSE', res.status, null, res.retryAfterSec);
}
