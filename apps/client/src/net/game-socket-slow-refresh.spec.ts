// QA-P1-14 — socket game khi refresh rất chậm (PROTOCOL.md mục 2.3, 2.4; A-216, A-249, A-273): CONNECT watchdog chỉ
// tính từ lúc gửi gói CONNECT, nên thời gian chờ token không bao giờ thành `INTERNAL` hay khung `game-error` "máy chủ gặp
// sự cố". Server đóng engine trong lúc chờ (connectTimeout) → backoff như mất transport, lần thử sau dùng chung lần
// refresh đang chạy (AuthClient thật, đúng một POST); có token thì gửi CONNECT ngay và lần thử sau không xoay token thêm.
// Refresh rốt cuộc bị từ chối (D-43: server đã xoay mà phản hồi mất) → về Đăng nhập với "phiên đã kết thúc".
import { RECONNECT_DELAY_MAX_MS } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { characterStore } from '../state/character-store';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { AuthClient, AuthRefreshError, REFRESH_PATH } from './auth-client';
import { CONNECT_WATCHDOG_MS } from './game-socket';
import { handleRefreshFailure } from './refresh-failure';
import {
  ACCOUNT_A,
  apiErrorResponse,
  createFakeFetch,
  deferred,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from './testing/fake-fetch';
import { CHARACTER_ID, connectActive, createHarness, WELCOME, type Harness } from './testing/game-socket-harness';
import { flushMicrotasks } from './testing/manual-timers';

const OLD = fakeAccessToken('old');
const FRESH = fakeAccessToken('fresh');
/** `connectTimeout` của server (A-273): engine chưa vào namespace nào thì bị đóng. */
const SERVER_CONNECT_TIMEOUT_MS = 12_000;
/** Độ trễ dài nhất của lịch nối lại với random = 0: sau 4 mốc, 12 s sau lần hỏng (D-55). */
const BACKOFF_MAX_MS = RECONNECT_DELAY_MAX_MS;

beforeEach(() => {
  characterStore.getState().select(CHARACTER_ID);
  screenStore.getState().showScreen('game');
});

afterEach(() => {
  sessionStore.getState().clearSession();
});

/** AuthClient thật trên fetch giả; app/game-session.ts đóng socket ('account-cleared') ngay khi tab mất phiên. */
function withRealAuth(route: FakeRoute): { h: Harness; refreshCount: () => number; off: () => void } {
  const { fetchFn, requests } = createFakeFetch(route);
  const auth = new AuthClient({ fetchFn, sessionStore, runWithLock: (_name, task) => task() });
  auth.acceptAuthResponse({ accessToken: OLD, account: ACCOUNT_A });
  const h = createHarness({ auth, onRefreshFailure: handleRefreshFailure });
  const off = sessionStore.subscribe((s, prev) => {
    if (prev.tabAccountId !== null && s.tabAccountId === null) h.socket.close('account-cleared');
  });
  return { h, refreshCount: () => requests.filter((r) => r.path === REFRESH_PATH).length, off };
}

/** Đang chơi → mất transport → lần nối lại nhận `AUTH_EXPIRED` → lần thử kế ép refresh (POST đang chờ). */
async function forcedRefreshPending(h: Harness): Promise<void> {
  await connectActive(h);
  h.io.fire('disconnect', 'transport close');
  h.timers.advance(1_000);
  await flushMicrotasks();
  h.io.rejectConnect({ code: 'AUTH_EXPIRED', message: 'x' });
  await flushMicrotasks();
}

describe('GameSocket — refresh chậm (QA-P1-14)', () => {
  it('refresh lâu hơn CONNECT_WATCHDOG_MS: watchdog chưa chạy, không tính INTERNAL, không server-error; có token thì gửi CONNECT', async () => {
    const h = createHarness();
    const slow = deferred<string>();
    h.auth.getAccessToken.mockReturnValueOnce(slow.promise);
    h.socket.connect();
    await flushMicrotasks();
    h.timers.advance(60_000);
    expect(h.io.disconnectCalls).toBe(0);
    expect(h.socket.connection).toBe('connecting');
    expect(h.exits).toEqual([]);
    expect(h.io.authSent).toEqual([]);
    slow.resolve('tok-slow');
    await flushMicrotasks();
    expect(h.io.authSent.map((a) => a.token)).toEqual(['tok-slow']);
    h.io.acceptConnect();
    h.io.fire('session:welcome', WELCOME);
    expect(h.welcomes).toEqual([WELCOME]);
  });

  it('CONNECT watchdog tính từ lúc gửi gói CONNECT, không từ lúc bắt đầu lần thử', async () => {
    const h = createHarness();
    const slow = deferred<string>();
    h.auth.getAccessToken.mockReturnValueOnce(slow.promise);
    h.socket.connect();
    h.timers.advance(10_000);
    slow.resolve('tok-slow');
    await flushMicrotasks();
    h.io.acceptConnect(); // server nhận CONNECT nhưng không gửi welcome
    h.timers.advance(CONNECT_WATCHDOG_MS - 1);
    expect(h.socket.connection).toBe('connecting');
    h.timers.advance(1);
    expect(h.io.disconnectCalls).toBe(1);
    expect(h.socket.connection).toBe('reconnecting');
  });

  it('server đóng engine nhiều lần lúc chờ refresh → backoff, dùng chung một POST, không INTERNAL; xong thì gửi CONNECT', async () => {
    const late = deferred<Response>();
    const { h, refreshCount, off } = withRealAuth((req) =>
      req.path === REFRESH_PATH ? late.promise : apiErrorResponse(404, 'NOT_FOUND'),
    );
    await forcedRefreshPending(h);
    expect(refreshCount()).toBe(1);
    for (let i = 0; i < 6; i += 1) {
      h.timers.advance(SERVER_CONNECT_TIMEOUT_MS);
      h.io.fire('disconnect', 'transport close');
      expect(h.socket.connection).toBe('reconnecting');
      h.timers.advance(BACKOFF_MAX_MS);
      await flushMicrotasks();
      expect(h.socket.connection).toBe('connecting');
    }
    expect(h.exits).toEqual([]);
    expect(refreshCount()).toBe(1);
    expect(h.io.authSent.map((a) => a.token)).toEqual([OLD, OLD]); // lần đầu + lần bị AUTH_EXPIRED

    late.resolve(jsonResponse(200, { accessToken: FRESH, account: ACCOUNT_A }));
    await vi.waitFor(() => expect(h.io.authSent).toHaveLength(3));
    expect(h.io.authSent[2]?.token).toBe(FRESH);
    h.io.acceptConnect();
    h.io.fire('session:welcome', { ...WELCOME, resumed: true });
    // Lần ngắt sau dùng token vừa nhận: refresh ép đã xong, không xoay token thêm.
    h.io.fire('disconnect', 'transport close');
    h.timers.advance(1_000);
    await vi.waitFor(() => expect(h.io.authSent).toHaveLength(4));
    expect(h.io.authSent[3]?.token).toBe(FRESH);
    expect(refreshCount()).toBe(1);
    off();
  });

  it('refresh chậm rồi lỗi mạng, lần sau 401 REFRESH_INVALID → về Đăng nhập (SESSION_EXPIRED), không bao giờ game-error', async () => {
    let calls = 0;
    const late = deferred<Response>();
    const { h, refreshCount, off } = withRealAuth((req) => {
      if (req.path !== REFRESH_PATH) return apiErrorResponse(404, 'NOT_FOUND');
      calls += 1;
      return calls === 1 ? late.promise : apiErrorResponse(401, 'REFRESH_INVALID');
    });
    await forcedRefreshPending(h);
    h.timers.advance(60_000);
    late.reject(new TypeError('Failed to fetch')); // phản hồi mất sau khi server đã xoay
    await vi.waitFor(() => expect(h.socket.connection).toBe('reconnecting'));
    expect(screenStore.getState().screen).toBe('game'); // lỗi mạng: tạm thời
    h.timers.advance(BACKOFF_MAX_MS);
    await vi.waitFor(() => expect(screenStore.getState().screen).toBe('login'));
    expect(screenStore.getState().notice).toBe('SESSION_EXPIRED');
    expect(h.socket.connection).toBe('closed');
    expect(h.exits).toEqual([]);
    expect(refreshCount()).toBe(2);
    h.timers.advance(60_000);
    expect(h.io.authSent).toHaveLength(2); // không CONNECT nào nữa
    off();
  });

  it('refresh bị từ chối sau khi chờ lâu → closed, về Đăng nhập; không đếm INTERNAL', async () => {
    const h = createHarness({ onRefreshFailure: handleRefreshFailure });
    const slow = deferred<string>();
    h.auth.getAccessToken.mockReturnValueOnce(slow.promise);
    h.socket.connect();
    await flushMicrotasks();
    h.timers.advance(60_000);
    slow.reject(new AuthRefreshError('REFRESH_INVALID', 401, null, true));
    await flushMicrotasks();
    expect(h.socket.connection).toBe('closed');
    expect(h.exits).toEqual([]);
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'SESSION_EXPIRED' });
  });
});
