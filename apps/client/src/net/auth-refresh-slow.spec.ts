// QA-P1-14 (PROTOCOL.md mục 2.4, 10.5; D-43): POST /api/auth/refresh không bao giờ bị client huỷ theo hẹn giờ. Phản hồi
// tới rất muộn (server quá tải: QA đo được 81 s) vẫn được nhận; trong lúc chờ, hẹn giờ chủ động, REST và socket dùng
// chung đúng một request, Web Lock giữ tới khi có phản hồi, nên cookie cũ không bao giờ bị gửi lại. Lỗi mạng thật (server
// đã xoay mà phản hồi mất) thì lần sau nhận 401 REFRESH_INVALID → về Đăng nhập với "phiên đã kết thúc". Phản hồi muộn
// của phiên cũ (tab đã đăng xuất/đăng nhập lại) không đụng phiên mới. Đăng nhập/đăng xuất chờ refresh: auth-exclusive.spec.ts.
import { AUTH_REFRESH_LOCK_NAME } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { AuthRefreshError, BACKGROUND_RETRY_BASE_MS, BACKGROUND_RETRY_MAX_MS, REFRESH_PATH } from './auth-client';
import { buildHandshakeAuth } from './handshake-auth';
import { REQUEST_TIMEOUT_MS } from './http';
import { handleRefreshFailure } from './refresh-failure';
import { setupAuthHarness as setup } from './testing/auth-harness';
import { ACCOUNT_A, ACCOUNT_B, apiErrorResponse, deferred, fakeAccessToken, jsonResponse } from './testing/fake-fetch';

const CHARACTER = '11111111-1111-4111-8111-111111111111';
const SHORT = fakeAccessToken('short', 10); // sống 10 s: refresh chủ động hẹn ở 6,75 s
const PROACTIVE_AT_MS = 6_750;
const FRESH = fakeAccessToken('fresh');
const SLOW_MS = 81_000; // refresh chậm nhất QA đo được (P1-M4-SMOKE mục 7)

beforeEach(() => {
  vi.useFakeTimers();
  sessionStore.getState().clearSession();
  screenStore.getState().showScreen('character-select');
});

afterEach(() => {
  sessionStore.getState().clearSession(); // huỷ hẹn giờ refresh chủ động
  vi.useRealTimers();
});

describe('AuthClient — refresh chậm (QA-P1-14, D-43)', () => {
  it('phản hồi tới sau 81 s: không huỷ, không gửi lại; hẹn giờ, REST và socket dùng chung một request; nhận token mới', async () => {
    const late = deferred<Response>();
    const t = setup((req) => {
      if (req.path === REFRESH_PATH) return late.promise;
      return req.headers.authorization === `Bearer ${FRESH}`
        ? jsonResponse(200, { characters: [], maxCharacters: 3 })
        : apiErrorResponse(401, 'AUTH_EXPIRED');
    });
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS); // refresh chủ động bắt đầu
    expect(t.refreshes()).toHaveLength(1);

    const rest = t.api.request({ method: 'GET', path: '/api/characters', auth: 'required' });
    const socket = buildHandshakeAuth(CHARACTER, '0.1.0', t.auth, false);
    const forced = buildHandshakeAuth(CHARACTER, '0.1.0', t.auth, true); // sau AUTH_EXPIRED: ép refresh
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(SLOW_MS - REQUEST_TIMEOUT_MS);
    expect(t.refreshes()).toHaveLength(1);
    expect(t.refreshes()[0]?.signal).toBeNull(); // không có tín hiệu huỷ nào
    expect(t.lock).toEqual({ held: 1, names: [AUTH_REFRESH_LOCK_NAME] }); // Web Lock còn giữ
    // Đang chờ thì không có hẹn thử lại nền nào chạy (chỉ hẹn lại sau khi request kết thúc).
    await vi.advanceTimersByTimeAsync(BACKGROUND_RETRY_MAX_MS * 2);
    expect(t.refreshes()).toHaveLength(1);
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null });

    late.resolve(jsonResponse(200, { accessToken: FRESH, account: ACCOUNT_A }));
    expect((await rest).status).toBe(200);
    expect((await socket).token).toBe(FRESH);
    expect((await forced).token).toBe(FRESH);
    expect(t.lock.held).toBe(0);
    expect(t.refreshes()).toHaveLength(1);
    expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH, tabAccountId: ACCOUNT_A.id });
    const sent = t.requests.filter((r) => r.path === '/api/characters').map((r) => r.headers.authorization);
    expect(sent).toEqual([`Bearer ${FRESH}`]); // REST chờ refresh, không gửi token sắp hết hạn
  });

  it('lỗi mạng thật rồi lần sau 401 REFRESH_INVALID (server đã xoay) → về Đăng nhập kèm SESSION_EXPIRED', async () => {
    let calls = 0;
    const t = setup((req) => {
      if (req.path !== REFRESH_PATH) return apiErrorResponse(404, 'NOT_FOUND');
      calls += 1;
      return calls === 1 ? Promise.reject(new TypeError('Failed to fetch')) : apiErrorResponse(401, 'REFRESH_INVALID');
    });
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS);
    expect(t.refreshes()).toHaveLength(1);
    // Lỗi mạng: tạm thời, giữ phiên, không đổi màn; thử lại sau BACKGROUND_RETRY_BASE_MS.
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null });

    await vi.advanceTimersByTimeAsync(BACKGROUND_RETRY_BASE_MS);
    expect(t.refreshes()).toHaveLength(2);
    expect(sessionStore.getState()).toMatchObject({ accessToken: null, tabAccountId: null });
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'SESSION_EXPIRED' });
    await vi.advanceTimersByTimeAsync(BACKGROUND_RETRY_MAX_MS * 2);
    expect(t.refreshes()).toHaveLength(2); // mất phiên: không thử lại nữa
  });
});

describe('AuthClient — phản hồi refresh muộn của phiên cũ (QA-P1-14)', () => {
  const LATE_A = fakeAccessToken('late-a');
  const SHORT_B = fakeAccessToken('short-b', 10);
  const FRESH_B = fakeAccessToken('fresh-b');

  it.each<[string, () => Response]>([
    ['401 REFRESH_INVALID', () => apiErrorResponse(401, 'REFRESH_INVALID')],
    ['200 của phiên cũ', () => jsonResponse(200, { accessToken: LATE_A, account: ACCOUNT_A })],
  ])(
    'tới (%s) sau khi tab đã đăng nhập lại: giữ phiên mới, không đổi màn, hẹn giờ của phiên mới vẫn chạy',
    async (_label, lateResponse) => {
      const late = deferred<Response>();
      const t = setup((req) => {
        if (req.path !== REFRESH_PATH) return apiErrorResponse(404, 'NOT_FOUND');
        return t.refreshes().length === 1
          ? late.promise
          : jsonResponse(200, { accessToken: FRESH_B, account: ACCOUNT_B });
      });
      t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
      await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS); // refresh chủ động của phiên A bắt đầu và treo
      // Phiên A mất theo đường khác (resetClientState), người chơi đăng nhập lại tài khoản B trên tab này.
      sessionStore.getState().clearSession();
      t.auth.acceptAuthResponse({ accessToken: SHORT_B, account: ACCOUNT_B });
      late.resolve(lateResponse());
      await vi.advanceTimersByTimeAsync(0);
      expect(sessionStore.getState()).toMatchObject({ accessToken: SHORT_B, tabAccountId: ACCOUNT_B.id });
      expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null });

      await vi.advanceTimersByTimeAsync(PROACTIVE_AT_MS);
      expect(t.refreshes()).toHaveLength(2);
      expect(sessionStore.getState()).toMatchObject({ accessToken: FRESH_B, tabAccountId: ACCOUNT_B.id });
    },
  );

  it('bị từ chối khi tab chưa có phiên mới: người gọi nhận lỗi stale, handleRefreshFailure không đổi màn', async () => {
    const late = deferred<Response>();
    const t = setup(() => late.promise);
    t.auth.acceptAuthResponse({ accessToken: SHORT, account: ACCOUNT_A });
    const pending = t.auth.refresh().catch((e: unknown) => e);
    sessionStore.getState().clearSession();
    screenStore.getState().showScreen('login', { notice: 'LOGGED_OUT' });
    late.resolve(apiErrorResponse(401, 'REFRESH_INVALID'));
    const err = await pending;
    expect(err).toBeInstanceOf(AuthRefreshError);
    expect(err).toMatchObject({ code: 'REFRESH_INVALID', hadSession: false, stale: true });
    expect(handleRefreshFailure(err)).toBe('transient');
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'LOGGED_OUT' });
  });
});
