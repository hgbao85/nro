// SmoothnessMeter với đồng hồ vẽ (D-49, D-54, A-303): mẫu độ trễ (a) đọc `renderTick(now)` lúc áp dụng snapshot,
// ngay sau `noteSnapshot` cùng `now`, nên bằng đúng (tick − tick vẽ mà nội suy dùng ở cùng `now`) × 50; với ClockSync
// thật và snapshot tới muộn, (a) không có mẫu ngoài [70, 130] còn độ trễ theo đích (công thức cũ, chỉ báo cáo) thì có.
import { TICK_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { ClockSync } from '../../net/clock-sync';
import { RemoteEntityStore } from '../entities/remote-entity-store';
import { InterpolationSystem } from '../systems/interpolation-system';
import { SMOOTHNESS_WARMUP_MS, SmoothnessMeter } from './smoothness-meter';

describe('SmoothnessMeter — độ trễ lúc áp dụng snapshot', () => {
  it('[70, 130] ms; trước khởi động chỉ cập nhật lastDelayMs', () => {
    let noted = 0;
    let lag = 2;
    const meter = new SmoothnessMeter({ renderTick: () => noted - lag, targetTick: () => noted - lag });
    const apply = (tick: number, now: number): void => {
      noted = tick; // như WorldFeed: ghi nhận vào đồng hồ trước khi đo
      meter.onSnapshotApplied(tick, now);
    };
    apply(10, 0);
    expect(meter.lastDelayMs).toBe(100);
    meter.reset(0);
    const at = SMOOTHNESS_WARMUP_MS + 20;
    apply(11, at);
    lag = 2.7; // 135 ms
    apply(12, at);
    lag = 1.3; // 65 ms
    apply(13, at);
    const s = meter.snapshot();
    expect(s.interpDelayMs).toMatchObject({ count: 3, over: 2 });
    expect(meter.lastDelayMs).toBeCloseTo(65, 6);
    expect(s.violations.map((v) => v.metric)).toEqual(['delay', 'delay']);
  });

  it('ClockSync thật, cứ 7 snapshot một cái trễ 45 ms: (a) đạt; mẫu = (tick − renderTick của nội suy) × 50', () => {
    const clock = new ClockSync();
    const meter = new SmoothnessMeter(clock);
    const interp = new InterpolationSystem(clock);
    const store = new RemoteEntityStore();
    clock.resetWithWelcome({ serverTime: 1_000_000, tick: 0 }, 0); // đích = now/50 − 2: snapshot k tới hạn lúc 50k
    meter.reset(0);
    let at = 0;
    for (let k = 1; k <= 160; k++) {
      at = Math.max(at, k * TICK_MS + (k % 7 === 0 ? 45 : 5)); // TCP giữ thứ tự
      store.applySnapshot(k, []);
      clock.noteSnapshot(k, at);
      meter.onSnapshotApplied(k, at);
      interp.update(at, store, k); // frame cùng `now`: nội suy đọc đúng tick vẽ mà số đo đã dùng
      expect(meter.lastDelayMs).toBe((k - interp.renderTick) * TICK_MS);
    }
    const s = meter.snapshot();
    expect(s.interpDelayMs.count).toBeGreaterThan(100);
    expect(s.interpDelayMs.over).toBe(0);
    expect(s.interpDelayMs.min).toBeGreaterThanOrEqual(75 - 1e-6);
    expect(s.interpDelayMs.max).toBeLessThanOrEqual(125 + 1e-6);
    expect(s.extras.targetDelay.outside70_130).toBeGreaterThan(10); // công thức cũ: 100 − 45 = 55 ms
    expect(s.extras.targetDelay.min).toBeCloseTo(55, 6);
    expect(s.violations).toEqual([]);
  });
});
