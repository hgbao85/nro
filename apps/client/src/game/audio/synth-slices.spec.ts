// Lát sinh âm thanh (A-257): lát đầu luôn ở tác vụ sau; mỗi lát dừng khi hết ngân sách (luôn làm ít nhất một bước);
// huỷ thì không chạy thêm; lịch mặc định dùng requestIdleCallback (ngân sách = min(thời gian rảnh, trần), quá hạn chờ
// thì đủ trần), không có thì setTimeout 0. Việc sinh thật chia lát vẫn ra đúng từng mẫu như sinh một lượt.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAudioJob, generateAudio } from '../assets/procedural/audio';
import { AUDIO_SYNTH_IDLE_TIMEOUT_MS, AUDIO_SYNTH_SLICE_MS, AUDIO_SYNTH_STEP_UNITS } from '../game-constants';
import { idleSliceScheduler, runInSlices } from './synth-slices';
import { FakeClock, ManualSlices } from './testing/fake-audio';

function countingJob(total: number, clock: FakeClock, msPerStep: number) {
  const units: number[] = [];
  return {
    units,
    step(n: number): boolean {
      units.push(n);
      clock.t += msPerStep;
      return units.length >= total;
    },
  };
}

describe('runInSlices', () => {
  it('không chạy trong hàm gọi; mỗi lát dừng khi hết ngân sách; done gọi một lần ở lát cuối', () => {
    const clock = new FakeClock();
    const slices = new ManualSlices();
    const job = countingJob(7, clock, 1.5);
    const done = vi.fn();
    runInSlices(job, slices.schedule, clock.now, done);
    expect(job.units).toHaveLength(0);
    const perSlice: number[] = [];
    let before = 0;
    while (slices.runNext(4)) {
      perSlice.push(job.units.length - before);
      before = job.units.length;
    }
    expect(perSlice).toEqual([3, 3, 1]); // 1,5 ms mỗi bước: 1,5 → 3 → 4,5 ≥ 4
    expect(job.units.every((n) => n === AUDIO_SYNTH_STEP_UNITS)).toBe(true);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('ngân sách 0 (trình duyệt không còn thời gian rảnh) vẫn làm một bước mỗi lát', () => {
    const clock = new FakeClock();
    const slices = new ManualSlices();
    const job = countingJob(3, clock, 1);
    runInSlices(job, slices.schedule, clock.now, () => undefined);
    expect(slices.flush(0)).toBe(3);
  });

  it('huỷ giữa chừng: không chạy thêm bước nào, done không được gọi', () => {
    const clock = new FakeClock();
    const slices = new ManualSlices();
    const job = countingJob(10, clock, 1);
    const done = vi.fn();
    const cancel = runInSlices(job, slices.schedule, clock.now, done);
    slices.runNext(4);
    cancel();
    expect(slices.flush(4)).toBe(0);
    expect(job.units).toHaveLength(4);
    expect(done).not.toHaveBeenCalled();
  });

  it('việc sinh thật chia lát nhỏ ra đúng từng mẫu như sinh một lượt', () => {
    const clock = new FakeClock();
    const slices = new ManualSlices();
    for (const key of ['sfx_ui_click', 'sfx_jump'] as const) {
      const job = createAudioJob(key);
      runInSlices(
        job,
        slices.schedule,
        () => (clock.t += 1),
        () => undefined,
      );
      expect(slices.flush(0)).toBeGreaterThan(0);
      expect(job.result().samples).toEqual(generateAudio(key).samples);
    }
  });
});

describe('idleSliceScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('không có requestIdleCallback: setTimeout 0, ngân sách bằng trần; huỷ được', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    idleSliceScheduler(run);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledWith(AUDIO_SYNTH_SLICE_MS);
    const other = vi.fn();
    idleSliceScheduler(other)();
    vi.runAllTimers();
    expect(other).not.toHaveBeenCalled();
  });

  it('có requestIdleCallback: hạn chờ AUDIO_SYNTH_IDLE_TIMEOUT_MS, ngân sách min(thời gian rảnh, trần); quá hạn → trần', () => {
    const callbacks: ((d: { didTimeout: boolean; timeRemaining(): number }) => void)[] = [];
    const ric = vi.fn((cb: (typeof callbacks)[number], _opts: { timeout: number }) => callbacks.push(cb));
    const cic = vi.fn();
    vi.stubGlobal('requestIdleCallback', ric);
    vi.stubGlobal('cancelIdleCallback', cic);
    const run = vi.fn();
    idleSliceScheduler(run);
    idleSliceScheduler(run);
    const cancel = idleSliceScheduler(run);
    expect(ric).toHaveBeenCalledTimes(3);
    expect(ric.mock.calls[0]?.[1]).toEqual({ timeout: AUDIO_SYNTH_IDLE_TIMEOUT_MS });
    callbacks[0]?.({ didTimeout: false, timeRemaining: () => 1.5 });
    callbacks[1]?.({ didTimeout: false, timeRemaining: () => 40 });
    callbacks[2]?.({ didTimeout: true, timeRemaining: () => 0 });
    expect(run.mock.calls.map((c) => c[0] as number)).toEqual([1.5, AUDIO_SYNTH_SLICE_MS, AUDIO_SYNTH_SLICE_MS]);
    cancel();
    expect(cic).toHaveBeenCalledWith(3);
  });
});
