// D-55 — lịch nối lại của GameSocket (PROTOCOL.md mục 1.4; ARCHITECTURE.md mục 13.2; A-216): hạn mở engine theo loại
// lần thử (lần đầu, Thử lại, refresh rồi nối lại, RATE_LIMITED 10 s; lần theo mốc 3 s); cắt 5 s, các lần thử hỏng ngay
// → nối lại ≤ 6 s rồi resume; lần thử treo tới hết hạn mở → 1 s, 4 s, 7 s, không tính INTERNAL; mất mạng 10 phút → tính
// cả kết nối trước khi rớt, ≤ 9 lần bắt đầu kết nối trong mọi cửa sổ 60 s (< 10 của D-28); RATE_LIMITED không tiêu mốc;
// welcome và Thử lại bắt đầu đợt mới; INTERNAL liên tiếp → server-error ở lần thứ 5 (8–8,5 s từ lần kết nối đầu,
// 20–23,5 s sau khi rớt); sau một lần thử bắt đầu muộn (RATE_LIMITED chờ lâu, pageshow, refresh chậm) các mốc đã qua
// không chạy dồn.
import { RECONNECT_GRACE_MS, RECONNECT_OPEN_TIMEOUT_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { SOCKET_CONNECT_TIMEOUT_MS } from './game-socket';
import { maxInWindow } from './testing/backoff-sim';
import { deferred } from './testing/fake-fetch';
import { connectActive, createHarness, WELCOME, type Harness } from './testing/game-socket-harness';
import { flushMicrotasks } from './testing/manual-timers';

const OPEN = RECONNECT_OPEN_TIMEOUT_MS;
const DEFAULT_OPEN = SOCKET_CONNECT_TIMEOUT_MS;

/** Chạy tới hẹn kế tiếp (lần thử do lịch hẹn) và để auth của lần thử đó chạy xong. */
async function advanceToNextStart(h: Harness): Promise<void> {
  const before = h.io.connectCalls;
  const at = h.timers.nextAt;
  if (at === null) throw new Error('không có lần thử nào được hẹn');
  h.timers.advance(at - h.timers.now);
  await flushMicrotasks();
  expect(h.io.connectCalls).toBe(before + 1);
}

/** Mỗi lần thử hỏng ngay lúc bắt đầu (`connect_error` không mã: mất mạng, bị từ chối) tới lần bắt đầu lúc ≥ `upAt`. */
async function failFastUntil(h: Harness, upAt: number): Promise<void> {
  for (;;) {
    await advanceToNextStart(h);
    if (h.timers.now >= upAt) return;
    h.io.rejectConnect(undefined);
  }
}

/** Lần thử kế bắt đầu rồi treo (engine không mở) tới hết hạn mở của nó: Manager báo `connect_error` không mã. */
async function hangOnce(h: Harness): Promise<void> {
  await advanceToNextStart(h);
  h.timers.advance(h.io.openTimeouts.at(-1) ?? Number.NaN);
  h.io.rejectConnect(undefined);
}

/** Mỗi lần thử bị server từ chối `INTERNAL` ngay lúc bắt đầu (Redis/PostgreSQL hỏng) cho tới khi rời màn Game. */
async function rejectInternalUntilExit(h: Harness): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    h.io.rejectConnect({ code: 'INTERNAL', message: 'x' });
    if (h.exits.length > 0) return;
    await advanceToNextStart(h);
  }
  throw new Error('chưa rời màn Game sau 20 lần INTERNAL');
}

/** Đang chơi, tới mốc `atMs` thì mất transport; trả mốc mất kết nối. */
async function lostAt(h: Harness, atMs: number): Promise<number> {
  await connectActive(h);
  h.timers.advance(atMs - h.timers.now);
  h.io.fire('disconnect', 'transport close');
  return h.timers.now;
}

/** Mốc bắt đầu các lần thử sau lần kết nối đầu tiên, tính từ `origin`. */
const startsFrom = (h: Harness, origin: number): number[] => h.io.connectTimes.slice(1).map((t) => t - origin);

describe('GameSocket — lịch nối lại D-55', () => {
  it('hạn mở engine: lần đầu 10 s; 4 lần theo mốc sau khi mất kết nối 3 s; sau các mốc lại 10 s', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    await failFastUntil(h, lost + 32_000);
    expect(startsFrom(h, lost)).toEqual([1_000, 3_000, 5_500, 8_000, 20_000, 32_000]);
    expect(h.io.openTimeouts).toEqual([DEFAULT_OPEN, OPEN, OPEN, OPEN, OPEN, DEFAULT_OPEN, DEFAULT_OPEN]);
  });

  it('Thử lại, AUTH_EXPIRED (refresh rồi nối lại), RATE_LIMITED: hạn mở engine mặc định 10 s', async () => {
    const retry = createHarness();
    await connectActive(retry);
    retry.socket.close('leave');
    retry.socket.retryNow();

    const auth = createHarness();
    auth.socket.connect();
    await flushMicrotasks();
    auth.io.rejectConnect({ code: 'AUTH_EXPIRED', message: 'x' });

    const limited = createHarness();
    limited.socket.connect();
    await flushMicrotasks();
    limited.io.rejectConnect({ code: 'RATE_LIMITED', message: 'x', retryAfterMs: 2_000 });
    limited.timers.advance(2_000);

    for (const h of [retry, auth, limited]) expect(h.io.openTimeouts).toEqual([DEFAULT_OPEN, DEFAULT_OPEN]);
  });

  it.each<[number, number[]]>([
    [0, [1_000, 3_000, 5_500]],
    [0.999, [1_500, 3_500, 6_000]],
  ])('random %s, cắt 5 s, các lần thử hỏng ngay lúc %j ms: nối lại ≤ 6 s rồi resume', async (r, expected) => {
    const h = createHarness({ random: () => r });
    const lost = await lostAt(h, 30_000);
    await failFastUntil(h, lost + 5_000);
    expect(startsFrom(h, lost)).toEqual(expected);
    h.io.acceptConnect();
    h.io.fire('session:welcome', { ...WELCOME, resumed: true });
    expect(h.socket.reconnectAttempt).toBe(0);
    expect(h.exits).toEqual([]);
  });

  it('lần thử treo tới hết hạn mở: 1 s, hết hạn 4 s thì thử ngay, lần 3 lúc 7 s; không bao giờ tính INTERNAL', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    for (let i = 0; i < 6; i += 1) await hangOnce(h);
    expect(startsFrom(h, lost)).toEqual([1_000, 4_000, 7_000, 10_000, 25_000, 47_000]);
    expect(h.io.openTimeouts.slice(1)).toEqual([OPEN, OPEN, OPEN, OPEN, DEFAULT_OPEN, DEFAULT_OPEN]);
    expect(startsFrom(h, lost).filter((t) => t < RECONNECT_GRACE_MS).length).toBeGreaterThanOrEqual(2);
    expect(h.socket.connection).toBe('reconnecting');
    expect(h.exits).toEqual([]);
  });

  it.each([0, 0.999])(
    'random %s, mất mạng 10 phút ngay sau khi kết nối: tính cả kết nối đó, mọi cửa sổ 60 s ≤ 9 lần (< 10, D-28)',
    async (r) => {
      const h = createHarness({ random: () => r });
      const lost = await lostAt(h, 0);
      await failFastUntil(h, lost + 600_000);
      expect(maxInWindow(h.io.connectTimes, 60_000)).toBeLessThanOrEqual(9);
      expect(maxInWindow(h.io.connectTimes.slice(1), 60_000)).toBeLessThanOrEqual(8);
      expect(h.exits).toEqual([]);
    },
  );

  it('RATE_LIMITED không tiêu mốc: chờ retryAfterMs (hạn mở 10 s), lần kế vẫn theo mốc 3 s tính từ lúc mất kết nối', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    await advanceToNextStart(h);
    h.io.rejectConnect({ code: 'RATE_LIMITED', message: 'x', retryAfterMs: 500 });
    expect(h.socket.reconnectAttempt).toBe(1);
    await advanceToNextStart(h);
    h.io.rejectConnect(undefined);
    expect(h.socket.reconnectAttempt).toBe(2);
    await advanceToNextStart(h);
    expect(startsFrom(h, lost)).toEqual([1_000, 1_500, 3_000]);
    expect(h.io.openTimeouts.slice(1)).toEqual([OPEN, DEFAULT_OPEN, OPEN]);
  });

  it.each<[number, number[]]>([
    [0, [0, 1_000, 3_000, 5_500, 8_000]],
    [0.999, [0, 1_500, 3_500, 6_000, 8_500]],
  ])(
    'random %s, INTERNAL ngay từ lần kết nối đầu: các lần thử lúc %j ms, lần thứ 5 → server-error ngay lúc đó',
    async (r, expected) => {
      const h = createHarness({ random: () => r });
      h.socket.connect();
      await flushMicrotasks();
      await rejectInternalUntilExit(h);
      expect(h.io.connectTimes).toEqual(expected);
      expect(h.timers.now).toBe(expected.at(-1));
      expect(h.exits).toEqual([{ kind: 'server-error' }]);
      expect(h.socket.connection).toBe('failed');
    },
  );

  it.each<[number, number[]]>([
    [0, [1_000, 3_000, 5_500, 8_000, 20_000]],
    [0.999, [1_500, 3_500, 6_000, 8_500, 23_497]],
  ])(
    'random %s, rớt kết nối rồi mọi lần thử nhận INTERNAL: thử lúc %j ms sau khi rớt, lần thứ 5 → server-error',
    async (r, expected) => {
      const h = createHarness({ random: () => r });
      const lost = await lostAt(h, 30_000);
      await advanceToNextStart(h);
      await rejectInternalUntilExit(h);
      expect(startsFrom(h, lost)).toEqual(expected);
      expect(h.timers.now - lost).toBe(expected.at(-1));
      expect(h.exits).toEqual([{ kind: 'server-error' }]);
    },
  );

  it('RATE_LIMITED chờ 20 s ở mốc đầu rồi các lần sau hỏng ngay: các mốc đã qua không chạy dồn (cách nhau 1 s)', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    await advanceToNextStart(h);
    h.io.rejectConnect({ code: 'RATE_LIMITED', message: 'x', retryAfterMs: 20_000 });
    await failFastUntil(h, lost + 24_000);
    expect(startsFrom(h, lost)).toEqual([1_000, 21_000, 22_000, 23_000, 24_000]);
    expect(h.io.openTimeouts.slice(1)).toEqual([OPEN, DEFAULT_OPEN, OPEN, OPEN, OPEN]);
  });

  it('pageshow (bfcache) lúc các mốc đã qua, vẫn mất mạng: nối ngay rồi các mốc còn lại cách nhau 1 s, không dồn', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    await failFastUntil(h, lost + 3_000); // lần 0 (1 s) hỏng; lần 1 bắt đầu lúc 3 s
    h.io.rejectConnect(undefined); // lần 2 hẹn lúc 5,5 s
    h.timers.advance(1_000);
    h.socket.suspendForPageHide();
    h.timers.advance(120_000);
    const shownAt = h.timers.now;
    h.socket.resumeAfterPageShow();
    await flushMicrotasks();
    h.io.rejectConnect(undefined);
    await failFastUntil(h, shownAt + 2_000);
    expect(startsFrom(h, shownAt).filter((t) => t >= 0)).toEqual([0, 1_000, 2_000]);
    expect(h.io.openTimeouts.slice(-3)).toEqual([DEFAULT_OPEN, OPEN, OPEN]);
  });

  it('AUTH_EXPIRED rồi refresh chậm 9 s: lần nối lại hỏng thì thử ngay một lần, các mốc sau cách nhau 1 s', async () => {
    const h = createHarness();
    const lost = await lostAt(h, 30_000);
    await advanceToNextStart(h);
    const slow = deferred<string>();
    h.auth.refresh.mockReturnValueOnce(slow.promise);
    h.io.rejectConnect({ code: 'AUTH_EXPIRED', message: 'x' }); // refresh rồi nối lại ngay, lần thử chờ token
    h.timers.advance(9_000);
    slow.resolve('tok-slow');
    await flushMicrotasks();
    h.io.rejectConnect(undefined);
    await failFastUntil(h, lost + 12_000);
    expect(startsFrom(h, lost)).toEqual([1_000, 1_000, 10_000, 11_000, 12_000]);
  });

  it('welcome và Thử lại bắt đầu đợt mới: mốc 1 s tính lại từ lần mất kết nối (hoặc lần hỏng) sau đó', async () => {
    const h = createHarness();
    const first = await lostAt(h, 30_000);
    await failFastUntil(h, first + 3_000);
    h.io.acceptConnect();
    h.io.fire('session:welcome', { ...WELCOME, resumed: true });
    h.timers.advance(20_000);
    const second = h.timers.now;
    h.io.fire('disconnect', 'transport close');
    await advanceToNextStart(h);
    expect(h.timers.now - second).toBe(1_000); // không chạy ngay theo mốc của đợt trước
    h.io.rejectConnect(undefined);
    h.socket.retryNow(); // Thử lại: nối ngay (10 s), đếm lại từ 0
    await flushMicrotasks();
    const retriedAt = h.timers.now;
    h.io.rejectConnect(undefined);
    expect(h.socket.reconnectAttempt).toBe(1);
    await advanceToNextStart(h);
    expect(h.timers.now - retriedAt).toBe(1_000);
    expect(h.io.openTimeouts.slice(-3)).toEqual([OPEN, DEFAULT_OPEN, OPEN]);
  });
});
