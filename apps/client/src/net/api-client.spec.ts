// P1-36: refresh một lần cho nhiều 401 đồng thời, gọi lại request gốc đúng 1 lần, mọi nhánh refresh lỗi
// (PROTOCOL.md mục 2.4, QA-P0-55) và tab đổi tài khoản (D-27, NT1-48: qua 401 của REST và qua refresh chủ động hẹn giờ).
import { AUTH_REFRESH_LOCK_NAME } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { ApiClient } from './api-client';
import { AuthClient, BACKGROUND_RETRY_MAX_MS } from './auth-client';
import { ApiRequestError } from './http';
import { handleRefreshFailure } from './refresh-failure';
import {
  ACCOUNT_A,
  ACCOUNT_B,
  apiErrorResponse,
  createFakeFetch,
  deferred,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from './testing/fake-fetch';
import type { LockRunner } from './web-lock';

const NOW = 1_000_000;
const OLD = fakeAccessToken('old');
const FRESH = fakeAccessToken('fresh');
const LIST = { characters: [], maxCharacters: 3 };

function setup(route: FakeRoute, now: () => number = () => NOW) {
  const { fetchFn, requests } = createFakeFetch(route);
  const lockNames: string[] = [];
  const runWithLock: LockRunner = (name, task) => {
    lockNames.push(name);
    return task();
  };
  const auth = new AuthClient({ fetchFn, sessionStore, runWithLock, now, onBackgroundFailure: handleRefreshFailure });
  const api = new ApiClient({
    fetchFn,
    auth,
    onRefreshFailure: handleRefreshFailure,
    currentToken: () => sessionStore.getState().accessToken,
  });
  const listCharacters = () => api.request({ method: 'GET', path: '/api/characters', auth: 'required' });
  const count = (path: string) => requests.filter((r) => r.path === path).length;
  return { auth, api, requests, lockNames, listCharacters, count };
}

/** Server giả: /api/characters chỉ nhận FRESH; refresh trả `refresh()`. */
function serverWith(refresh: () => Response | Promise<Response>): FakeRoute {
  return (req) => {
    if (req.path === '/api/auth/refresh') return refresh();
    if (req.path === '/api/characters') {
      return req.headers.authorization === `Bearer ${FRESH}`
        ? jsonResponse(200, LIST)
        : apiErrorResponse(401, 'AUTH_EXPIRED');
    }
    return apiErrorResponse(404, 'NOT_FOUND');
  };
}

const refreshOk =
  (account = ACCOUNT_A) =>
  () =>
    jsonResponse(200, { accessToken: FRESH, account });

async function rejectionOf(promise: Promise<unknown>): Promise<ApiRequestError> {
  const error = await promise.then(
    () => null,
    (err: unknown) => err,
  );
  if (!(error instanceof ApiRequestError)) throw new Error('Mong đợi ApiRequestError');
  return error;
}

beforeEach(() => {
  sessionStore.getState().clearSession();
  screenStore.getState().showScreen('character-select');
});

afterEach(() => {
  sessionStore.getState().clearSession(); // huỷ hẹn giờ refresh chủ động của mọi AuthClient
  vi.useRealTimers();
});

describe('ApiClient — refresh single-flight', () => {
  it('nhiều 401 AUTH_EXPIRED đồng thời → đúng 1 lần refresh, mỗi request gọi lại đúng 1 lần', async () => {
    const gate = deferred<void>();
    const t = setup(serverWith(() => gate.promise.then(refreshOk())));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const pending = Promise.all([t.listCharacters(), t.listCharacters(), t.listCharacters()]);
    await vi.waitFor(() => expect(t.count('/api/characters')).toBe(3)); // cả 3 đã nhận 401 với token cũ
    gate.resolve();
    const results = await pending;

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(t.count('/api/auth/refresh')).toBe(1);
    expect(t.count('/api/characters')).toBe(6);
    expect(t.requests.filter((r) => r.headers.authorization === `Bearer ${FRESH}`)).toHaveLength(3);
    expect(sessionStore.getState().accessToken).toBe(FRESH);
  });

  it('token sắp hết hạn → refresh trước khi gửi, các request đồng thời dùng chung một refresh', async () => {
    let now = NOW;
    const t = setup(serverWith(refreshOk()), () => now);
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });
    now = NOW + 899_000; // còn < REST_MIN_TOKEN_VALIDITY_MS

    await Promise.all([t.listCharacters(), t.listCharacters()]);
    expect(t.count('/api/auth/refresh')).toBe(1);
    expect(t.requests.filter((r) => r.headers.authorization === `Bearer ${OLD}`)).toHaveLength(0);
  });

  it('refresh giữ Web Lock dw-auth-refresh, không gửi Bearer, luôn gửi cookie', async () => {
    const t = setup(serverWith(refreshOk()));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });
    await t.listCharacters();

    expect(t.lockNames).toEqual([AUTH_REFRESH_LOCK_NAME]);
    const refresh = t.requests.find((r) => r.path === '/api/auth/refresh');
    expect(refresh?.method).toBe('POST');
    expect(refresh?.headers.authorization).toBeUndefined();
    expect(t.requests.every((r) => r.credentials === 'include')).toBe(true);
  });

  it('request public không gửi Bearer dù đang có phiên', async () => {
    const t = setup(() => jsonResponse(200, { ok: true }));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });
    await t.api.request({ method: 'POST', path: '/api/auth/forgot-password', body: { email: 'a@example.test' } });
    expect(t.requests[0]?.headers.authorization).toBeUndefined();
  });

  it('gọi lại đúng 1 lần: token mới vẫn bị 401 → mất phiên, về Login, không thử lần 3', async () => {
    const t = setup((req) =>
      req.path === '/api/auth/refresh' ? refreshOk()() : apiErrorResponse(401, 'AUTH_INVALID'),
    );
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error.handled).toBe(true);
    expect(t.count('/api/characters')).toBe(2);
    expect(t.count('/api/auth/refresh')).toBe(1);
    expect(sessionStore.getState().accessToken).toBeNull();
    expect(screenStore.getState().screen).toBe('login');
  });
});

describe('ApiClient — phân nhánh refresh lỗi (PROTOCOL.md mục 2.4)', () => {
  it('401 REFRESH_INVALID → xoá token trong RAM, về Login (báo phiên đã kết thúc)', async () => {
    const t = setup(serverWith(() => apiErrorResponse(401, 'REFRESH_INVALID')));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error).toMatchObject({ code: 'REFRESH_INVALID', handled: true });
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, account: null, tabAccountId: null });
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'SESSION_EXPIRED' });
    expect(t.count('/api/characters')).toBe(1);
  });

  it('chưa có phiên (Boot) + 401 → Login không kèm thông báo', async () => {
    const t = setup(serverWith(() => apiErrorResponse(401, 'REFRESH_INVALID')));
    await expect(t.auth.getAccessToken()).rejects.toMatchObject({ code: 'REFRESH_INVALID', hadSession: false });
    expect(handleRefreshFailure(await t.auth.getAccessToken().catch((e: unknown) => e))).toBe('logged-out');
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: null });
  });

  it('403 ACCOUNT_BANNED → xoá phiên, về Login kèm thông báo', async () => {
    const t = setup(serverWith(() => apiErrorResponse(403, 'ACCOUNT_BANNED')));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error).toMatchObject({ code: 'ACCOUNT_BANNED', handled: true });
    expect(sessionStore.getState().accessToken).toBeNull();
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'ACCOUNT_BANNED' });
  });

  it('503 MAINTENANCE → màn bảo trì, giữ phiên (cookie chưa xoay, D-43)', async () => {
    const t = setup(serverWith(() => apiErrorResponse(503, 'MAINTENANCE')));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error).toMatchObject({ code: 'MAINTENANCE', handled: true });
    expect(screenStore.getState().screen).toBe('maintenance');
    expect(sessionStore.getState()).toMatchObject({ accessToken: OLD, tabAccountId: ACCOUNT_A.id });
  });

  it.each([
    ['503 SERVICE_UNAVAILABLE', () => apiErrorResponse(503, 'SERVICE_UNAVAILABLE'), 'SERVICE_UNAVAILABLE'],
    ['429 RATE_LIMITED', () => apiErrorResponse(429, 'RATE_LIMITED', { 'retry-after': '7' }), 'RATE_LIMITED'],
    ['500 INTERNAL', () => apiErrorResponse(500, 'INTERNAL'), 'INTERNAL'],
    ['lỗi mạng', () => Promise.reject(new TypeError('Failed to fetch')), 'NETWORK'],
  ] as const)('%s → không đăng xuất, báo lỗi thử lại được', async (_label, refresh, code) => {
    const t = setup(serverWith(refresh));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error).toMatchObject({ code, handled: false });
    if (code === 'RATE_LIMITED') expect(error.retryAfterSec).toBe(7);
    expect(sessionStore.getState()).toMatchObject({ accessToken: OLD, tabAccountId: ACCOUNT_A.id });
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null });
  });
});

describe('AuthClient — tab đổi tài khoản (D-27)', () => {
  it('refresh trả tài khoản khác → bỏ token vừa nhận, về Login kèm thông báo, không gọi logout', async () => {
    const t = setup(serverWith(refreshOk(ACCOUNT_B)));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });

    const error = await rejectionOf(t.listCharacters());
    expect(error.handled).toBe(true);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, account: null, tabAccountId: null });
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'ACCOUNT_CHANGED' });
    expect(t.count('/api/auth/logout')).toBe(0);
    expect(t.requests.filter((r) => r.headers.authorization === `Bearer ${FRESH}`)).toHaveLength(0);
  });

  it('refresh cùng tài khoản → giữ phiên, tabAccountId không đổi', async () => {
    const t = setup(serverWith(refreshOk(ACCOUNT_A)));
    t.auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });
    await t.listCharacters();
    expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH, tabAccountId: ACCOUNT_A.id });
  });
});

describe('AuthClient — refresh chủ động trước khi hết hạn', () => {
  it('lỗi tạm thời → giữ phiên và thử lại có backoff; lần sau thành công thì có token mới', async () => {
    vi.useFakeTimers();
    let fail = true;
    const t = setup(
      serverWith(() => (fail ? apiErrorResponse(503, 'SERVICE_UNAVAILABLE') : refreshOk()())),
      () => Date.now(),
    );
    t.auth.acceptAuthResponse({ accessToken: fakeAccessToken('short', 10), account: ACCOUNT_A });

    await vi.advanceTimersByTimeAsync(7_000); // hẹn ở 75% thời gian sống còn lại
    expect(t.count('/api/auth/refresh')).toBe(1);
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    expect(screenStore.getState().screen).toBe('character-select');

    fail = false;
    await vi.advanceTimersByTimeAsync(5_000); // BACKGROUND_RETRY_BASE_MS
    expect(t.count('/api/auth/refresh')).toBe(2);
    expect(sessionStore.getState().accessToken).toBe(FRESH);
  });

  it('refresh chủ động (hẹn giờ) trả tài khoản khác → bỏ token, về Login kèm ACCOUNT_CHANGED, không gọi logout (NT1-48)', async () => {
    vi.useFakeTimers();
    const t = setup(serverWith(refreshOk(ACCOUNT_B)), () => Date.now());
    t.auth.acceptAuthResponse({ accessToken: fakeAccessToken('short', 10), account: ACCOUNT_A });

    await vi.advanceTimersByTimeAsync(7_000); // hẹn ở 75% thời gian sống còn lại; không có request REST nào
    expect(t.count('/api/auth/refresh')).toBe(1);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, account: null, tabAccountId: null });
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'ACCOUNT_CHANGED' });
    expect(t.count('/api/auth/logout')).toBe(0);
    expect(t.requests.filter((r) => r.headers.authorization === `Bearer ${FRESH}`)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(BACKGROUND_RETRY_MAX_MS * 2);
    expect(t.count('/api/auth/refresh')).toBe(1); // không hẹn refresh nào nữa
    expect(t.requests).toHaveLength(1);
  });
});
