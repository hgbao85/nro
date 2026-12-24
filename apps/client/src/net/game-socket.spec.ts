// P1-41 — vòng đời kết nối của GameSocket (PROTOCOL.md mục 2.3, 2.4, 5.15; ARCHITECTURE.md mục 13; A-216, A-222):
// auth mỗi gói CONNECT, refresh lỗi không gửi token rỗng, AUTH_* refresh đúng một lần, PROTOCOL_MISMATCH, RATE_LIMITED,
// INTERNAL tối đa 5 lần, CONNECT watchdog 12 s, kick, close idempotent, pagehide/pageshow.
import { PROTOCOL_VERSION } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { CONNECT_WATCHDOG_MS, SOCKET_CONNECT_TIMEOUT_MS } from './game-socket';
import { CHARACTER_ID, connectActive, connectToMap, createHarness, WELCOME } from './testing/game-socket-harness';
import { flushMicrotasks } from './testing/manual-timers';

describe('GameSocket — handshake', () => {
  it('mỗi gói CONNECT có auth đủ 4 trường, token còn sống ≥ 30 s', async () => {
    const h = createHarness();
    h.socket.connect();
    expect(h.socket.connection).toBe('connecting');
    await flushMicrotasks();
    expect(h.io.authSent).toEqual([
      { token: 'tok-cached', characterId: CHARACTER_ID, protocolVersion: PROTOCOL_VERSION, clientVersion: '0.1.0' },
    ]);
    expect(h.auth.getAccessToken).toHaveBeenCalledWith({ minValidityMs: 30_000 });
    expect(h.io.openTimeouts).toEqual([SOCKET_CONNECT_TIMEOUT_MS]); // lần đầu: hạn mở engine mặc định 10 s (D-55)
  });

  it('refresh lỗi tạm thời: ngắt, không gửi CONNECT, thử lại theo backoff', async () => {
    const h = createHarness();
    h.auth.getAccessToken.mockRejectedValueOnce(new Error('NETWORK'));
    h.socket.connect();
    await flushMicrotasks();
    expect(h.io.authSent).toEqual([]); // không bao giờ cb với token rỗng
    expect(h.io.disconnectCalls).toBe(1);
    expect(h.onRefreshFailure).toHaveBeenCalledTimes(1);
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.socket.reconnectAttempt).toBe(1);
    h.timers.advance(999);
    expect(h.io.connectCalls).toBe(1);
    h.timers.advance(1);
    expect(h.io.connectCalls).toBe(2);
    await flushMicrotasks();
    expect(h.io.authSent.map((a) => a.token)).toEqual(['tok-cached']);
  });

  it('refresh lỗi mất phiên: đóng, không thử lại (handleRefreshFailure tự đổi màn)', async () => {
    const h = createHarness();
    h.onRefreshFailure.mockReturnValueOnce('logged-out');
    h.auth.getAccessToken.mockRejectedValueOnce(new Error('REFRESH_INVALID'));
    h.socket.connect();
    await flushMicrotasks();
    expect(h.socket.connection).toBe('closed');
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(1);
    expect(h.io.authSent).toEqual([]);
  });

  it.each(['AUTH_EXPIRED', 'AUTH_INVALID'])(
    '%s: refresh đúng một lần rồi nối lại; lần hai → logged-out',
    async (code) => {
      const h = createHarness();
      h.socket.connect();
      await flushMicrotasks();
      h.io.rejectConnect({ code, message: 'x' });
      expect(h.io.connectCalls).toBe(2); // nối lại ngay
      await flushMicrotasks();
      expect(h.auth.refresh).toHaveBeenCalledTimes(1);
      expect(h.io.authSent.map((a) => a.token)).toEqual(['tok-cached', 'tok-fresh']);
      h.io.rejectConnect({ code, message: 'x' });
      expect(h.auth.clearAccessToken).toHaveBeenCalledTimes(1);
      expect(h.exits).toEqual([{ kind: 'logged-out' }]);
      expect(h.socket.connection).toBe('failed');
    },
  );

  it('PROTOCOL_MISMATCH: tải lại một lần; đã tải lại rồi → version-stuck', async () => {
    const h = createHarness();
    h.socket.connect();
    await flushMicrotasks();
    h.io.rejectConnect({ code: 'PROTOCOL_MISMATCH', message: 'x' });
    expect(h.onVersionMismatch).toHaveBeenCalledTimes(1);
    expect(h.socket.connection).toBe('closed');
    expect(h.exits).toEqual([]);

    const stuck = createHarness();
    stuck.onVersionMismatch.mockReturnValueOnce(false);
    stuck.socket.connect();
    await flushMicrotasks();
    stuck.io.rejectConnect({ code: 'PROTOCOL_MISMATCH', message: 'x' });
    expect(stuck.exits).toEqual([{ kind: 'version-stuck' }]);
    expect(stuck.socket.connection).toBe('failed');
  });

  it('RATE_LIMITED: chờ retryAfterMs + ngẫu nhiên 0..500 ms, không tăng bộ đếm backoff', async () => {
    const h = createHarness({ random: () => 0.4 });
    h.socket.connect();
    await flushMicrotasks();
    h.io.rejectConnect({ code: 'RATE_LIMITED', message: 'x', retryAfterMs: 2_000 });
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.socket.reconnectAttempt).toBe(0);
    h.timers.advance(2_199);
    expect(h.io.connectCalls).toBe(1);
    h.timers.advance(1);
    expect(h.io.connectCalls).toBe(2);
  });

  it('INTERNAL (và mã lạ) thử lại có backoff; lần thứ 5 → server-error', async () => {
    const h = createHarness();
    h.socket.connect();
    for (let i = 1; i <= 5; i += 1) {
      await flushMicrotasks();
      expect(h.io.connectCalls).toBe(i);
      h.io.rejectConnect({ code: i === 3 ? 'SOMETHING_NEW' : 'INTERNAL', message: 'x' });
      h.timers.advance(10_000);
    }
    expect(h.exits).toEqual([{ kind: 'server-error' }]);
    expect(h.socket.connection).toBe('failed');
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(5);
  });

  it('connect_error không có mã (tầng transport) → backoff', async () => {
    const h = createHarness();
    h.socket.connect();
    await flushMicrotasks();
    h.io.rejectConnect(undefined);
    expect(h.socket.connection).toBe('reconnecting');
    h.timers.advance(1_000);
    expect(h.io.connectCalls).toBe(2);
  });

  it.each([
    ['SERVER_FULL', { kind: 'character-select', notice: 'GAME_SERVER_FULL' }],
    ['CHARACTER_NOT_FOUND', { kind: 'character-select', notice: 'GAME_CHARACTER_MISSING' }],
    ['ACCOUNT_BANNED', { kind: 'banned' }],
    ['MAINTENANCE', { kind: 'maintenance' }],
  ] as const)('%s → rời màn Game, không nối lại', async (code, exit) => {
    const h = createHarness();
    h.socket.connect();
    await flushMicrotasks();
    h.io.rejectConnect({ code, message: 'x' });
    expect(h.exits).toEqual([exit]);
    expect(h.socket.connection).toBe('failed');
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(1);
  });

  it('CONNECT watchdog: 12 s chưa có welcome → ngắt rồi backoff như INTERNAL', async () => {
    const h = createHarness();
    h.socket.connect();
    await flushMicrotasks();
    h.io.acceptConnect(); // server nhận CONNECT nhưng không gửi welcome
    h.timers.advance(CONNECT_WATCHDOG_MS - 1);
    expect(h.socket.connection).toBe('connecting');
    h.timers.advance(1);
    expect(h.io.disconnectCalls).toBe(1);
    expect(h.socket.connection).toBe('reconnecting');
    h.timers.advance(1_000);
    expect(h.io.connectCalls).toBe(2);
  });

  it('welcome: gọi onWelcome, đặt lại bộ đếm (AUTH_* lại được refresh, INTERNAL đếm lại)', async () => {
    const h = createHarness();
    h.socket.connect();
    await flushMicrotasks();
    h.io.rejectConnect({ code: 'AUTH_INVALID', message: 'x' });
    await flushMicrotasks();
    h.io.acceptConnect();
    h.io.fire('session:welcome', WELCOME);
    expect(h.welcomes).toEqual([WELCOME]);
    expect(h.socket.reconnectAttempt).toBe(0);
    h.io.fire('disconnect', 'transport close');
    expect(h.socket.connection).toBe('reconnecting');
    h.timers.advance(1_000);
    await flushMicrotasks();
    h.io.rejectConnect({ code: 'AUTH_INVALID', message: 'x' });
    expect(h.exits).toEqual([]); // lại được refresh một lần
    expect(h.auth.refresh).toHaveBeenCalledTimes(2);
  });
});

describe('GameSocket — kick, ngắt, đóng', () => {
  it('kicked SERVER_SHUTDOWN → nối lại theo backoff', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('kicked', { reason: 'SERVER_SHUTDOWN', message: 'x' });
    h.io.fire('disconnect', 'io server disconnect');
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.exits).toEqual([]);
    h.timers.advance(1_000);
    expect(h.io.connectCalls).toBe(2);
  });

  it('kicked LOGGED_IN_ELSEWHERE → Chọn nhân vật, trạng thái kicked, không nối lại', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('kicked', { reason: 'LOGGED_IN_ELSEWHERE', message: 'x' });
    h.io.fire('disconnect', 'io server disconnect');
    expect(h.exits).toEqual([{ kind: 'character-select', notice: 'KICKED_ELSEWHERE' }]);
    expect(h.socket.connection).toBe('kicked');
    expect(h.auth.clearAccessToken).not.toHaveBeenCalled();
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(1);
  });

  it('kicked SESSION_REVOKED → xoá token, logged-out', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('kicked', { reason: 'SESSION_REVOKED', message: 'x' });
    expect(h.auth.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(h.exits).toEqual([{ kind: 'logged-out' }]);
  });

  it('io server disconnect không kèm kick → nối lại', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('disconnect', 'io server disconnect');
    expect(h.socket.connection).toBe('reconnecting');
  });

  it('close() idempotent: ngắt một lần, trạng thái closed, không nối lại', async () => {
    const h = createHarness();
    await connectActive(h);
    h.socket.close('leave');
    h.socket.close('logout');
    expect(h.io.disconnectCalls).toBe(1);
    expect(h.socket.connection).toBe('closed');
    expect(h.states.filter((s) => s === 'closed')).toHaveLength(1);
    h.timers.advance(60_000);
    expect(h.io.connectCalls).toBe(1);
  });

  it('pagehide ngắt ngay; pageshow (bfcache) nối lại; đã bị kick thì không nối lại', async () => {
    const h = createHarness();
    await connectActive(h);
    h.socket.suspendForPageHide();
    expect(h.socket.connection).toBe('closed');
    expect(h.io.disconnectCalls).toBe(1);
    h.socket.resumeAfterPageShow();
    expect(h.socket.connection).toBe('connecting');
    expect(h.io.connectCalls).toBe(2);

    const kicked = createHarness();
    await connectToMap(kicked);
    kicked.io.fire('kicked', { reason: 'IDLE_TIMEOUT', message: 'x' });
    kicked.socket.suspendForPageHide();
    kicked.socket.resumeAfterPageShow();
    expect(kicked.io.connectCalls).toBe(1);
  });

  it('retryNow sau khung lỗi: đếm lại từ đầu và nối ngay', async () => {
    const h = createHarness();
    await connectActive(h);
    h.socket.close('leave');
    h.socket.retryNow();
    expect(h.socket.connection).toBe('connecting');
    expect(h.io.connectCalls).toBe(2);
  });
});
