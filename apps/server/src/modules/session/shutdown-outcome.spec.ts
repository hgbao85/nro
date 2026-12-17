// D-52: mã thoát khi tắt êm còn nhân vật chưa lưu.
import { describe, expect, it } from 'vitest';
import { SHUTDOWN_UNSAVED_EXIT_CODE, ShutdownOutcome, shutdownExitCode } from './shutdown-outcome';

describe('ShutdownOutcome', () => {
  it('chưa tắt: không mất dữ liệu', () => {
    const o = new ShutdownOutcome();
    expect([o.lostData, o.unsaved]).toEqual([false, 0]);
  });

  it('bước lưu đang chạy hoặc hỏng giữa chừng: mất dữ liệu, unsaved = null', () => {
    const o = new ShutdownOutcome();
    o.flushStarted();
    expect([o.lostData, o.unsaved]).toEqual([true, null]);
  });

  it('lưu xong: theo số bản chưa lưu', () => {
    const o = new ShutdownOutcome();
    o.flushStarted();
    o.flushFinished(0);
    expect([o.lostData, o.unsaved]).toEqual([false, 0]);
    o.flushStarted();
    o.flushFinished(2);
    expect([o.lostData, o.unsaved]).toEqual([true, 2]);
  });
});

describe('shutdownExitCode', () => {
  it('chỉ đổi 0 thành 1 khi mất dữ liệu; mã khác giữ nguyên', () => {
    expect(SHUTDOWN_UNSAVED_EXIT_CODE).toBe(1);
    expect(shutdownExitCode(0, false)).toBe(0);
    expect(shutdownExitCode(0, true)).toBe(1);
    expect(shutdownExitCode(1, false)).toBe(1);
    expect(shutdownExitCode(1, true)).toBe(1);
    expect(shutdownExitCode(7, true)).toBe(7);
  });
});
