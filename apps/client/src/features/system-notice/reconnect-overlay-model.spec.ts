// Mô hình lớp phủ mất kết nối (P1-49, AR-16, A-311): mất < 1 s không hiện, từ 1 s hiện "Đang kết nối lại" kèm số lần
// thử và nguyên nhân, từ 60 s có "Thử lại", nối lại hiện "Đã kết nối lại" 1,5 s rồi ẩn; kick/thất bại/đóng thì ẩn;
// lần kết nối đầu thất bại cũng hiện. Mốc lấy từ hud-store thật (`setConnection(state, attempt, now)`).
import { beforeEach, describe, expect, it } from 'vitest';
import type { ConnectionState } from '../../net/game-socket-types';
import { createHudStore, type HudStore } from '../../state/hud-store';
import {
  nextOverlayChangeIn,
  RECONNECT_OVERLAY_DELAY_MS,
  RECONNECT_RETRY_AFTER_MS,
  RECONNECTED_SHOW_MS,
  reconnectOverlayView,
} from './reconnect-overlay-model';

let hud: HudStore;
const view = (now: number) => reconnectOverlayView(hud.getState(), now);
const wake = (now: number) => nextOverlayChangeIn(hud.getState(), now);
const go = (state: ConnectionState, attempt: number, now: number) => hud.getState().setConnection(state, attempt, now);

beforeEach(() => {
  hud = createHudStore();
});

describe('hằng số', () => {
  it('đúng AR-16 / A-311', () => {
    expect(RECONNECT_OVERLAY_DELAY_MS).toBe(1_000);
    expect(RECONNECT_RETRY_AFTER_MS).toBe(60_000);
    expect(RECONNECTED_SHOW_MS).toBe(1_500);
  });
});

describe('reconnectOverlayView', () => {
  it('đang chơi bình thường: ẩn, không hẹn giờ', () => {
    go('active', 0, 100);
    expect(view(5_000)).toEqual({ phase: 'hidden' });
    expect(wake(5_000)).toBeNull();
  });

  it('mất < 1 s rồi nối lại: không hiện gì, kể cả sau khi nối lại', () => {
    go('active', 0, 0);
    go('reconnecting', 1, 10_000);
    expect(view(10_000)).toEqual({ phase: 'hidden' });
    expect(view(10_999)).toEqual({ phase: 'hidden' });
    expect(wake(10_000)).toBe(1_000);
    go('connecting', 1, 10_400);
    go('loading-map', 1, 10_600);
    go('active', 0, 10_999);
    expect(view(10_999)).toEqual({ phase: 'hidden' });
    expect(view(11_500)).toEqual({ phase: 'hidden' });
    expect(wake(10_999)).toBeNull();
  });

  it('từ đúng 1 s: reconnecting với số lần thử, nguyên nhân mặc định network; 60 s có nút thử lại', () => {
    go('reconnecting', 1, 2_000);
    expect(view(3_000)).toEqual({ phase: 'reconnecting', cause: 'network', attempt: 1, retry: false });
    expect(wake(3_000)).toBe(59_000);
    go('connecting', 2, 4_000); // lần thử 2 đang chạy: lớp phủ vẫn hiện, lostAt giữ nguyên
    expect(view(4_000)).toEqual({ phase: 'reconnecting', cause: 'network', attempt: 2, retry: false });
    go('reconnecting', 3, 9_000);
    expect(view(61_999)).toMatchObject({ phase: 'reconnecting', attempt: 3, retry: false });
    expect(wake(61_999)).toBe(1);
    expect(view(62_000)).toMatchObject({ phase: 'reconnecting', retry: true });
    expect(wake(62_000)).toBeNull();
  });

  it('nguyên nhân server-restart sau kicked SERVER_SHUTDOWN', () => {
    hud.getState().setLossCause('server-restart');
    go('reconnecting', 1, 0);
    expect(view(1_000)).toEqual({ phase: 'reconnecting', cause: 'server-restart', attempt: 1, retry: false });
  });

  it('nối lại sau lần mất đã hiện: reconnected đúng 1,5 s rồi ẩn', () => {
    go('reconnecting', 1, 0);
    go('connecting', 1, 1_200);
    go('loading-map', 1, 1_400);
    go('active', 0, 2_000);
    expect(view(2_000)).toEqual({ phase: 'reconnected' });
    expect(wake(2_000)).toBe(1_500);
    expect(view(3_499)).toEqual({ phase: 'reconnected' });
    expect(view(3_500)).toEqual({ phase: 'hidden' });
    expect(wake(3_500)).toBeNull();
  });

  it('bị kick, thất bại, đã đóng, về idle trong lúc mất kết nối: ẩn', () => {
    for (const stopped of ['kicked', 'failed', 'closed', 'idle'] as const) {
      hud = createHudStore();
      go('reconnecting', 2, 0);
      expect(view(5_000).phase).toBe('reconnecting');
      go(stopped, 0, 5_000);
      expect(view(5_000), stopped).toEqual({ phase: 'hidden' });
      expect(wake(5_000), stopped).toBeNull();
    }
  });

  it('phòng thủ: lostAt còn mà trạng thái đã dừng vẫn ẩn', () => {
    const s = { connection: 'closed' as const, reconnectAttempt: 3, lostAt: 0, recoveredAt: null, lossCause: null };
    expect(reconnectOverlayView(s, 10_000)).toEqual({ phase: 'hidden' });
    expect(nextOverlayChangeIn(s, 10)).toBeNull();
  });

  it('lần kết nối đầu thất bại (reconnecting trước session:welcome) cũng hiện sau 1 s', () => {
    go('connecting', 0, 0);
    expect(view(3_000)).toEqual({ phase: 'hidden' });
    go('reconnecting', 1, 3_000);
    expect(view(3_999).phase).toBe('hidden');
    expect(view(4_000)).toEqual({ phase: 'reconnecting', cause: 'network', attempt: 1, retry: false });
  });

  it('nextOverlayChangeIn làm tròn lên, tối thiểu 1 ms', () => {
    go('reconnecting', 1, 0.4);
    expect(wake(0.5)).toBe(1_000); // 999,9 → 1000
    expect(wake(1_000.39)).toBe(1); // 0,01 ms → 1
  });
});
