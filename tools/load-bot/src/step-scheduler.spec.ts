import { afterEach, describe, expect, it, vi } from 'vitest';
import { delayToNext, dueSteps, MAX_CATCH_UP_STEPS, StepLoop } from './step-scheduler';

describe('dueSteps', () => {
  it('bám lịch tuyệt đối 50 ms', () => {
    expect(dueSteps(49, 0)).toEqual({ run: 0, skipped: 0 });
    expect(dueSteps(50, 0)).toEqual({ run: 1, skipped: 0 });
    expect(dueSteps(149, 1)).toEqual({ run: 1, skipped: 0 });
    expect(dueSteps(150, 1)).toEqual({ run: 2, skipped: 0 });
  });

  it('trễ nhiều: chạy bù tối đa 3 bước, phần còn lại bỏ', () => {
    expect(MAX_CATCH_UP_STEPS).toBe(3);
    expect(dueSteps(500, 0)).toEqual({ run: 3, skipped: 7 });
    expect(dueSteps(500, 10)).toEqual({ run: 0, skipped: 0 });
  });

  it('delayToNext', () => {
    expect(delayToNext(0, 0)).toBe(50);
    expect(delayToNext(60, 1)).toBe(40);
    expect(delayToNext(500, 3)).toBe(0);
  });
});

describe('StepLoop', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('trung bình đúng 20 bước/s theo đồng hồ, kể cả khi bộ hẹn giờ thức muộn', () => {
    vi.useFakeTimers();
    let now = 0;
    let steps = 0;
    const loop = new StepLoop(
      () => {
        steps += 1;
      },
      () => now,
    );
    loop.begin();
    for (let i = 0; i < 400; i += 1) {
      now += 50 + (i % 3) * 8; // đồng hồ thật chạy nhanh hơn bộ hẹn giờ: mỗi lần thức trễ 0–16 ms
      vi.advanceTimersByTime(50);
    }
    loop.stop();
    expect(Math.abs(steps + loop.skipped - Math.floor(now / 50))).toBeLessThanOrEqual(1);
    expect(loop.skipped).toBe(0);
    expect(loop.ran).toBe(steps);
  });

  it('stop() dừng hẳn', () => {
    vi.useFakeTimers();
    let now = 0;
    let steps = 0;
    const loop = new StepLoop(
      () => {
        steps += 1;
      },
      () => now,
    );
    loop.begin();
    loop.stop();
    now = 1000;
    vi.advanceTimersByTime(1000);
    expect(steps).toBe(0);
  });
});
