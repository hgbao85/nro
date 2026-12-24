// P1-49 — GameSocket trong lúc nối lại (PROTOCOL.md mục 2.4, 2.8, 5.15; ARCHITECTURE.md mục 13.4; A-255, A-296):
// mất transport → reconnecting + backoff; refresh lỗi tạm thời giữ reconnecting, không gửi CONNECT, không xoá token;
// refresh lỗi mất phiên/khoá/bảo trì/đổi tài khoản đổi màn đúng nhánh (net/refresh-failure.ts thật); kick
// SERVER_SHUTDOWN báo app một lần rồi nối lại theo backoff; `connect_error` không có mã (HTTP 403 lúc server tắt) →
// backoff, không tính vào bộ đếm INTERNAL. Lịch D-55 chi tiết: game-socket-reconnect-schedule.spec.ts.
import { RECONNECT_DELAY_MAX_MS } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { characterStore } from '../state/character-store';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { AuthRefreshError, type RefreshFailureCode } from './auth-client';
import { authClient } from './clients';
import { INTERNAL_MAX_ATTEMPTS } from './connect-error-policy';
import { handleRefreshFailure } from './refresh-failure';
import { ACCOUNT_A, fakeAccessToken } from './testing/fake-fetch';
import { connectActive, createHarness, WELCOME, type Harness } from './testing/game-socket-harness';
import { flushMicrotasks } from './testing/manual-timers';

const CHARACTER = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
  characterStore.getState().select(CHARACTER);
  screenStore.getState().showScreen('game');
});

afterEach(() => {
  sessionStore.getState().clearSession();
});

/** Phiên đang chơi, phân nhánh refresh bằng handleRefreshFailure thật; mất transport → reconnecting (lần hẹn 1). */
async function lostActive(): Promise<Harness> {
  const h = createHarness({ onRefreshFailure: handleRefreshFailure });
  await connectActive(h);
  h.io.fire('disconnect', 'transport close');
  return h;
}

/** Lần thử kế tiếp (sau `delayMs`) gặp refresh lỗi `code`. */
async function failNextRefresh(h: Harness, code: RefreshFailureCode, status: number, delayMs: number): Promise<void> {
  h.auth.getAccessToken.mockRejectedValueOnce(new AuthRefreshError(code, status, null, true));
  h.timers.advance(delayMs);
  await flushMicrotasks();
}

describe('GameSocket — nối lại sau khi mất transport', () => {
  it('transport close → reconnecting, hẹn backoff 1 s rồi nối lại với token mới mỗi gói CONNECT', async () => {
    const h = await lostActive();
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.socket.reconnectAttempt).toBe(1);
    expect(h.socket.canSendGameplay()).toBe(false);
    h.timers.advance(999);
    expect(h.io.connectCalls).toBe(1);
    h.timers.advance(1);
    expect(h.io.connectCalls).toBe(2);
    expect(h.socket.connection).toBe('connecting');
    await flushMicrotasks();
    expect(h.io.authSent).toHaveLength(2);
    h.io.acceptConnect();
    h.io.fire('session:welcome', { ...WELCOME, resumed: true });
    expect(h.socket.reconnectAttempt).toBe(0);
    expect(h.exits).toEqual([]);
  });

  it.each<[RefreshFailureCode, number]>([
    ['SERVICE_UNAVAILABLE', 503],
    ['RATE_LIMITED', 429],
    ['INTERNAL', 500],
    ['NETWORK', 0],
  ])('refresh %s khi nối lại → vẫn reconnecting, backoff, không CONNECT, không xoá token', async (code, status) => {
    const h = await lostActive();
    await failNextRefresh(h, code, status, 1_000);
    expect(h.io.connectCalls).toBe(2);
    expect(h.io.authSent).toHaveLength(1); // chỉ gói CONNECT đầu tiên; lần lỗi không gửi token rỗng
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.socket.reconnectAttempt).toBe(2);
    expect(h.timers.pending).toBe(1);
    expect(h.auth.clearAccessToken).not.toHaveBeenCalled();
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    expect(screenStore.getState().screen).toBe('game');
    h.timers.advance(2_000); // lần hẹn 2: mốc 3 s tính từ lúc mất kết nối = 2 s sau lần hỏng (random = 0, D-55)
    await flushMicrotasks();
    expect(h.io.connectCalls).toBe(3);
    expect(h.io.authSent.map((a) => a.token)).toEqual(['tok-cached', 'tok-cached']);
  });

  it('refresh REFRESH_INVALID → closed, về Đăng nhập (mất phiên), không nối lại', async () => {
    const h = await lostActive();
    await failNextRefresh(h, 'REFRESH_INVALID', 401, 1_000);
    expect(h.socket.connection).toBe('closed');
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'SESSION_EXPIRED' });
    expect(sessionStore.getState().accessToken).toBeNull();
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(2);
    expect(h.io.authSent).toHaveLength(1);
  });

  it.each<[RefreshFailureCode, number, string]>([
    ['ACCOUNT_BANNED', 403, 'ACCOUNT_BANNED'],
    ['ACCOUNT_CHANGED', 200, 'ACCOUNT_CHANGED'],
  ])('refresh %s → closed, về Đăng nhập kèm thông báo %s', async (code, status, notice) => {
    const h = await lostActive();
    await failNextRefresh(h, code, status, 1_000);
    expect(h.socket.connection).toBe('closed');
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice });
    expect(sessionStore.getState().tabAccountId).toBeNull();
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(2);
  });

  it.each<[RefreshFailureCode, number, string]>([
    ['ACCOUNT_CHANGED', 200, 'ACCOUNT_CHANGED'],
    ['REFRESH_INVALID', 401, 'SESSION_EXPIRED'],
  ])(
    'refresh %s tự xoá phiên, app đóng socket (account-cleared) trước lời từ chối → vẫn về Đăng nhập (%s)',
    async (code, status, notice) => {
      const h = await lostActive();
      // Như app/game-session.ts: tab mất phiên → đóng socket đồng bộ.
      const off = sessionStore.subscribe((s, prev) => {
        if (prev.tabAccountId !== null && s.tabAccountId === null) h.socket.close('account-cleared');
      });
      h.auth.getAccessToken.mockImplementationOnce(async () => {
        sessionStore.getState().clearSession(); // như AuthClient.clearAccessToken() trước khi ném lỗi
        throw new AuthRefreshError(code, status, null, true);
      });
      h.timers.advance(1_000);
      await flushMicrotasks();
      off();
      expect(h.socket.connection).toBe('closed');
      expect(screenStore.getState()).toMatchObject({ screen: 'login', notice });
      h.timers.advance(60_000);
      expect(h.io.connectCalls).toBe(2);
      expect(h.io.authSent).toHaveLength(1);
    },
  );

  it('lần thử bị bỏ vì đăng xuất (close logout) rồi refresh lỗi → không đổi màn lần nữa', async () => {
    const h = await lostActive();
    let rejectRefresh: (e: unknown) => void = () => undefined;
    h.auth.getAccessToken.mockImplementationOnce(
      () =>
        new Promise<string>((_resolve, reject) => {
          rejectRefresh = reject;
        }),
    );
    h.timers.advance(1_000);
    await flushMicrotasks();
    h.socket.close('logout');
    screenStore.getState().showScreen('login', { notice: 'LOGGED_OUT' });
    rejectRefresh(new AuthRefreshError('REFRESH_INVALID', 401, null, false));
    await flushMicrotasks();
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice: 'LOGGED_OUT' });
  });

  it('refresh MAINTENANCE → closed, màn bảo trì, giữ phiên (D-43)', async () => {
    const h = await lostActive();
    await failNextRefresh(h, 'MAINTENANCE', 503, 1_000);
    expect(h.socket.connection).toBe('closed');
    expect(screenStore.getState().screen).toBe('maintenance');
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(2);
  });
});

describe('GameSocket — server tắt (SERVER_SHUTDOWN, A-255, A-296)', () => {
  it.each(['io server disconnect', 'transport close'])(
    'kicked SERVER_SHUTDOWN → onServerShutdownKick một lần, rồi `%s` → backoff, không rời màn',
    async (reason) => {
      const h = createHarness();
      await connectActive(h);
      h.io.fire('kicked', { reason: 'SERVER_SHUTDOWN', message: 'x' });
      expect(h.onServerShutdownKick).toHaveBeenCalledTimes(1);
      expect(h.states.at(-1)).toBe('active'); // nguyên nhân được ghi TRƯỚC lần reconnecting
      h.io.fire('disconnect', reason);
      expect(h.socket.connection).toBe('reconnecting');
      expect(h.exits).toEqual([]);
      expect(h.auth.clearAccessToken).not.toHaveBeenCalled();
      h.timers.advance(1_000);
      expect(h.io.connectCalls).toBe(2);
      expect(h.onServerShutdownKick).toHaveBeenCalledTimes(1);
    },
  );

  it('kick khác SERVER_SHUTDOWN không gọi onServerShutdownKick', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('kicked', { reason: 'IDLE_TIMEOUT', message: 'x' });
    expect(h.onServerShutdownKick).not.toHaveBeenCalled();
    expect(h.exits).toEqual([{ kind: 'character-select', notice: 'KICKED_IDLE' }]);
  });

  it('connect_error không có data (HTTP 403 khi đang tắt) → backoff mãi, không tính INTERNAL', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('kicked', { reason: 'SERVER_SHUTDOWN', message: 'x' });
    h.io.fire('disconnect', 'io server disconnect');
    for (let i = 0; i < INTERNAL_MAX_ATTEMPTS + 3; i += 1) {
      h.timers.advance(RECONNECT_DELAY_MAX_MS); // sau 4 mốc: 12 s sau lần hỏng (random = 0, D-55)
      await flushMicrotasks();
      expect(h.socket.connection).toBe('connecting');
      h.io.rejectConnect(undefined);
      expect(h.socket.connection).toBe('reconnecting');
    }
    expect(h.exits).toEqual([]);
    expect(h.io.connectCalls).toBe(INTERNAL_MAX_ATTEMPTS + 4);
    h.timers.advance(RECONNECT_DELAY_MAX_MS);
    await flushMicrotasks();
    h.io.acceptConnect();
    h.io.fire('session:welcome', WELCOME);
    expect(h.socket.reconnectAttempt).toBe(0);
  });
});
