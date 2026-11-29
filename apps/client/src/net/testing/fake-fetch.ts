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
}

export type FakeRoute = (req: RecordedRequest) => Response | Promise<Response>;

export function createFakeFetch(route: FakeRoute): { fetchFn: FetchFn; requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    const headers = new Headers(init.headers);
    const req: RecordedRequest = {
      path: input,
      method: init.method ?? 'GET',
      headers: Object.fromEntries(headers.entries()),
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      credentials: init.credentials,
    };
    requests.push(req);
    return route(req);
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
}

export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
