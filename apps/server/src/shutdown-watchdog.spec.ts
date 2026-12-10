// AR-26, A-298: chốt 15 s sau tín hiệu tắt đầu tiên → log shutdown.timeout rồi exit(1); tín hiệu sau không hẹn thêm.
import type { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  armShutdownWatchdog,
  processWatchdogDeps,
  SHUTDOWN_SIGNALS,
  SHUTDOWN_TIMEOUT_MS,
  type ShutdownWatchdogDeps,
} from './shutdown-watchdog';

function fakeDeps() {
  const handlers = new Map<string, () => void>();
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const order: string[] = [];
  const deps: ShutdownWatchdogDeps = {
    signals: SHUTDOWN_SIGNALS,
    timeoutMs: SHUTDOWN_TIMEOUT_MS,
    once: (signal, fn) => handlers.set(signal, fn),
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    exit: (code) => order.push(`exit(${code})`),
    logError: (fields) => order.push(`log:${String(fields.msg)}:${String(fields.timeoutMs)}`),
  };
  return { deps, handlers, timers, order };
}

describe('armShutdownWatchdog', () => {
  it('nghe đủ SIGINT, SIGTERM, SIGHUP, SIGBREAK; chưa có tín hiệu thì không hẹn gì', () => {
    const t = fakeDeps();
    armShutdownWatchdog(t.deps);
    expect([...t.handlers.keys()]).toEqual(['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']);
    expect(t.timers).toEqual([]);
  });

  it('tín hiệu đầu → một hẹn 15 000 ms; chạy → log shutdown.timeout rồi exit(1)', () => {
    const t = fakeDeps();
    armShutdownWatchdog(t.deps);
    t.handlers.get('SIGINT')?.();
    expect(t.timers.map((x) => x.ms)).toEqual([15_000]);
    expect(t.order).toEqual([]);
    t.timers[0]?.fn();
    expect(t.order).toEqual(['log:shutdown.timeout:15000', 'exit(1)']);
  });

  it('tín hiệu thứ hai (cùng hoặc khác loại) không hẹn thêm', () => {
    const t = fakeDeps();
    armShutdownWatchdog(t.deps);
    t.handlers.get('SIGBREAK')?.();
    t.handlers.get('SIGINT')?.();
    t.handlers.get('SIGBREAK')?.();
    expect(t.timers).toHaveLength(1);
  });
});

describe('processWatchdogDeps', () => {
  it('đúng tín hiệu, hạn và logger', () => {
    const error = vi.fn();
    const deps = processWatchdogDeps({ error } as unknown as Logger);
    expect(deps.signals).toBe(SHUTDOWN_SIGNALS);
    expect(deps.timeoutMs).toBe(15_000);
    deps.logError({ msg: 'shutdown.timeout', timeoutMs: 15_000 });
    expect(error).toHaveBeenCalledWith({ msg: 'shutdown.timeout', timeoutMs: 15_000 });
  });
});
