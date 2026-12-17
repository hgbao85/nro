// QA-P1-14 (PROTOCOL.md mục 2.4; A-355): đăng nhập, đăng ký và đăng xuất chạy sau refresh đang chạy trong tab và trong
// Web Lock refresh (`AuthClient.runExclusive`), nên không phản hồi refresh nào ghi cookie sau phản hồi của chúng và đăng
// xuất mang token mới nhất. Refresh không có hạn phía client nên phần chờ có hạn 15 s (REQUEST_TIMEOUT_MS): quá hạn thì
// báo NETWORK như mọi REST khác, không gửi gì (kể cả về sau), người dùng bấm lại.
import { AUTH_REFRESH_LOCK_NAME } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { BACKGROUND_RETRY_MAX_MS, REFRESH_PATH } from './auth-client';
import { createApi } from './endpoints';
import { ApiRequestError, REQUEST_TIMEOUT_MS } from './http';
import { setupAuthHarness } from './testing/auth-harness';
import {
  ACCOUNT_A,
  ACCOUNT_B,
  apiErrorResponse,
  deferred,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from './testing/fake-fetch';

const SHORT = fakeAccessToken('short', 10); // sống 10 s: refresh chủ động hẹn ở 6,75 s
const PROACTIVE_AT_MS = 6_750;
const FRESH = fakeAccessToken('fresh');
const FRESH_B = fakeAccessToken('fresh-b');
const SLOW_MS = 81_000; // refresh chậm nhất QA đo được (P1-M4-SMOKE mục 7)
const LOGIN_PATH = '/api/auth/login';
const LOGOUT_PATH = '/api/auth/logout';
const LOGIN_BODY = { login: 'player_b', password: 'mat-khau-1', rememberMe: false };

function setup(route: FakeRoute) {
  const t = setupAuthHarness(route);
  const paths = () => t.requests.map((r) => r.path);
  return { ...t, api: createApi(t.api, t.auth), paths };
}

/** Promise kèm cờ đã xong; lỗi được giữ làm giá trị để đọc sau. */
function track<T>(promise: Promise<T>) {
  const state = { settled: false };
  const result = promise.then(
    (value) => value,
    (error: unknown) => error,
  );
  void result.finally(() => {
    state.settled = true;
  });
  return { state, result };
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStore.getState().clearSession();
  screenStore.getState().showScreen('character-select');
});

afterEach(() => {
  sessionStore.getState().clearSession(); // huỷ hẹn giờ refresh chủ động
  vi.useRealTimers();
});

describe('đăng xuất chờ refresh và Web Lock tối đa 15 s (QA-P1-14)', () => {
  it('refresh treo: tới 15 s báo NETWORK, không gửi, phiên giữ nguyên; refresh xong thì bấm lại mang token mới nhất', async () => {
    const late = deferred<Response>();
    const t = setup((req) => (req.path === REFRESH_PATH ? late.promise : jsonResponse(204, null)));
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS); // refresh chủ động bắt đầu và treo
    const out = track(t.api.logout());
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    expect(out.state.settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = await out.result;
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ code: 'NETWORK', status: 0 });
    expect(t.paths()).toEqual([REFRESH_PATH]);
    expect(sessionStore.getState()).toMatchObject({ accessToken: SHORT, tabAccountId: ACCOUNT_A.id });
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(t.paths()).toEqual([REFRESH_PATH]); // lần bấm đã hết hạn không bao giờ gửi muộn

    late.resolve(jsonResponse(200, { accessToken: FRESH, account: ACCOUNT_A }));
    await vi.advanceTimersByTimeAsync(0);
    expect(sessionStore.getState().accessToken).toBe(FRESH);
    await t.api.logout();
    expect(t.paths()).toEqual([REFRESH_PATH, LOGOUT_PATH]);
    expect(t.requests[1]?.headers.authorization).toBe(`Bearer ${FRESH}`);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, tabAccountId: null });
  });

  it('tab khác giữ Web Lock với refresh treo: tới 15 s báo NETWORK, không gửi gì, kể cả về sau', async () => {
    const t = setup(() => jsonResponse(204, null));
    t.auth.acceptAuthResponse({ accessToken: FRESH, account: ACCOUNT_A });
    void t.runWithLock(AUTH_REFRESH_LOCK_NAME, () => new Promise<never>(() => undefined));
    const out = track(t.api.logout());
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(await out.result).toMatchObject({ code: 'NETWORK', status: 0 });
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(t.requests).toEqual([]);
    expect(t.lock.held).toBe(1); // chỉ còn tác vụ của tab khác giữ khoá
    expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH, tabAccountId: ACCOUNT_A.id });
  });

  it('refresh trả lời trong 15 s: đăng xuất gửi ngay sau đó, mang token mới nhất', async () => {
    const late = deferred<Response>();
    const t = setup((req) => (req.path === REFRESH_PATH ? late.promise : jsonResponse(204, null)));
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS);
    const out = t.api.logout();
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1_000);
    expect(t.paths()).toEqual([REFRESH_PATH]);

    late.resolve(jsonResponse(200, { accessToken: FRESH, account: ACCOUNT_A }));
    await out;
    expect(t.paths()).toEqual([REFRESH_PATH, LOGOUT_PATH]);
    expect(t.requests[1]?.headers.authorization).toBe(`Bearer ${FRESH}`);
    expect(t.lock.names).toEqual([AUTH_REFRESH_LOCK_NAME, AUTH_REFRESH_LOCK_NAME]);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, tabAccountId: null });
  });

  it('hẹn giờ refresh tới lúc POST /api/auth/logout đang chạy: chờ khoá, phiên đã đổi thì không gửi cookie', async () => {
    const logoutRes = deferred<Response>();
    const t = setup((req) => (req.path === LOGOUT_PATH ? logoutRes.promise : apiErrorResponse(401, 'REFRESH_INVALID')));
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    const out = t.api.logout();
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS); // hẹn giờ chạy khi logout còn giữ khoá
    expect(t.lock).toEqual({ held: 1, names: [AUTH_REFRESH_LOCK_NAME, AUTH_REFRESH_LOCK_NAME] });

    logoutRes.resolve(jsonResponse(204, null));
    await out;
    await vi.advanceTimersByTimeAsync(BACKGROUND_RETRY_MAX_MS);
    expect(t.refreshes()).toHaveLength(0);
    expect(t.lock.held).toBe(0);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, tabAccountId: null });
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null }); // logoutSession đổi màn
  });
});

describe('đăng nhập lại khi refresh của phiên cũ còn chạy (QA-P1-14)', () => {
  it('POST /api/auth/login chỉ gửi sau khi refresh có phản hồi; phản hồi 401 của phiên cũ không xoá phiên mới', async () => {
    const late = deferred<Response>();
    let refreshAnswered = false;
    let loginAfterRefresh: boolean | null = null;
    const t = setup((req) => {
      if (req.path === REFRESH_PATH) return late.promise;
      loginAfterRefresh = refreshAnswered;
      return jsonResponse(200, { accessToken: FRESH_B, account: ACCOUNT_B });
    });
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS); // refresh chủ động của phiên A treo
    t.auth.clearAccessToken(); // mất phiên không qua đăng xuất (bị kick SESSION_REVOKED), về Đăng nhập
    screenStore.getState().showScreen('login', { notice: 'SESSION_EXPIRED' });
    const login = t.api.login(LOGIN_BODY);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(t.paths()).toEqual([REFRESH_PATH]);

    refreshAnswered = true;
    late.resolve(apiErrorResponse(401, 'REFRESH_INVALID'));
    expect(await login).toMatchObject({ accessToken: FRESH_B, account: ACCOUNT_B });
    expect(t.paths()).toEqual([REFRESH_PATH, LOGIN_PATH]);
    expect(loginAfterRefresh).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH_B, tabAccountId: ACCOUNT_B.id });
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'SESSION_EXPIRED' }); // màn do form đổi
  });

  it('refresh treo quá 15 s: đăng nhập báo NETWORK, không gửi POST, kể cả về sau', async () => {
    const late = deferred<Response>();
    const t = setup((req) =>
      req.path === REFRESH_PATH ? late.promise : jsonResponse(200, { accessToken: FRESH_B, account: ACCOUNT_B }),
    );
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS);
    t.auth.clearAccessToken();
    const login = track(t.api.login(LOGIN_BODY));
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(await login.result).toMatchObject({ code: 'NETWORK', status: 0 });
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(t.paths()).toEqual([REFRESH_PATH]);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, tabAccountId: null });
  });

  it('không có refresh nào đang chạy: đăng nhập gửi ngay, trong Web Lock refresh', async () => {
    const t = setup(() => jsonResponse(200, { accessToken: FRESH_B, account: ACCOUNT_B }));
    await t.api.login(LOGIN_BODY);
    expect(t.paths()).toEqual([LOGIN_PATH]);
    expect(t.lock).toEqual({ held: 0, names: [AUTH_REFRESH_LOCK_NAME] });
    expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH_B, tabAccountId: ACCOUNT_B.id });
  });
});
