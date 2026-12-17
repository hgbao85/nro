// Tiện ích test cho lớp mạng: fetch giả ghi lại request, JWT giả (không ký) và phản hồi JSON theo PROTOCOL.md mục 10.
// Chỉ test import file này; mã chạy thật không dùng.
import type { AccountDto, ApiErrorCode } from '@dw/shared';
import type { FetchFn } from '../http';

export interface RecordedRequest {
  path: string;
  method: string;
  headers: Readonly<Record<string, string>>;
  body: unknown;
  credentials: RequestCredentials | undefined;
  /** Tín hiệu huỷ của request; null khi không có (refresh, QA-P1-14). */
  signal: AbortSignal | null;
}

export type FakeRoute = (req: RecordedRequest) => Response | Promise<Response>;

/** Như `fetch` thật: tín hiệu huỷ bật (trước hoặc trong lúc chờ phản hồi) → từ chối bằng DOMException 'AbortError'. */
function abortable(signal: AbortSignal | null, response: Promise<Response>): Promise<Response> {
  if (signal === null) return response;
  return new Promise<Response>((resolve, reject) => {
    const onAbort = (): void => reject(new DOMException('The operation was aborted.', 'AbortError'));
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
    response.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export function createFakeFetch(route: FakeRoute): { fetchFn: FetchFn; requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const fetchFn: FetchFn = (input, init) => {
    const headers = new Headers(init.headers);
    const req: RecordedRequest = {
      path: input,
      method: init.method ?? 'GET',
      headers: Object.fromEntries(headers.entries()),
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      credentials: init.credentials,
      signal: init.signal ?? null,
    };
    requests.push(req);
    return abortable(req.signal, (async () => route(req))());
  };
  return { fetchFn, requests };
}

export function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

export function apiErrorResponse(status: number, code: ApiErrorCode, headers: Record<string, string> = {}): Response {
  return jsonResponse(status, { error: { code, message: code } }, headers);
}

const base64Url = (value: unknown): string =>
  btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** JWT giả có `iat`/`exp` (client chỉ đọc thời hạn, không kiểm chữ ký). */
export function fakeAccessToken(label: string, lifetimeSec = 900, iat = 1_700_000_000): string {
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({ sub: label, sid: label, iat, exp: iat + lifetimeSec })}.sig`;
}

export const ACCOUNT_A: AccountDto = { id: 'acc-a', username: 'player_a', email: 'a@example.test', role: 'PLAYER' };
export const ACCOUNT_B: AccountDto = { id: 'acc-b', username: 'player_b', email: 'b@example.test', role: 'PLAYER' };

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
