import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyedMutex, LockWaitTimeoutError } from './keyed-mutex';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('KeyedMutex', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('phục vụ người chờ đúng thứ tự đến (FIFO) và nhả khoá khi xong', async () => {
    const m = new KeyedMutex();
    const order: string[] = [];
    const gate = deferred();
    const first = m.runExclusive('acc', async () => {
      order.push('a:start');
      await gate.promise;
      order.push('a:end');
    });
    const second = m.runExclusive('acc', async () => {
      order.push('b');
    });
    const third = m.runExclusive('acc', async () => {
      order.push('c');
    });
    await flush();
    expect(order).toEqual(['a:start']);
    expect(m.isHeld('acc')).toBe(true);
    gate.resolve();
    await Promise.all([first, second, third]);
    expect(order).toEqual(['a:start', 'a:end', 'b', 'c']);
    expect(m.isHeld('acc')).toBe(false);
  });

  it('khoá khác nhau chạy song song', async () => {
    const m = new KeyedMutex();
    const gate = deferred();
    const held = m.runExclusive('a', () => gate.promise);
    let ranB = false;
    await m.runExclusive('b', async () => {
      ranB = true;
    });
    expect(ranB).toBe(true);
    expect(m.isHeld('a')).toBe(true);
    expect(m.isHeld('b')).toBe(false);
    gate.resolve();
    await held;
  });

  it('nhả khoá cả khi fn ném lỗi', async () => {
    const m = new KeyedMutex();
    await expect(m.runExclusive('k', () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(m.isHeld('k')).toBe(false);
    await expect(m.runExclusive('k', () => Promise.resolve(7))).resolves.toBe(7);
  });

  it('hết hạn chờ → LockWaitTimeoutError, fn không chạy, người sau vẫn tới lượt', async () => {
    vi.useFakeTimers();
    const m = new KeyedMutex();
    const gate = deferred();
    const held = m.runExclusive('acc', () => gate.promise);
    const fn = vi.fn(() => Promise.resolve('x'));
    const waiting = m.runExclusive('acc', fn, 100);
    const outcome = waiting.then(
      () => 'ok',
      (err: unknown) => err,
    );
    const later = m.runExclusive('acc', () => Promise.resolve('later'));
    await vi.advanceTimersByTimeAsync(100);
    const err = await outcome;
    expect(err).toBeInstanceOf(LockWaitTimeoutError);
    expect(fn).not.toHaveBeenCalled();
    gate.resolve();
    await held;
    await expect(later).resolves.toBe('later');
    expect(m.isHeld('acc')).toBe(false);
  });

  it('khoá rảnh thì không cần chờ, kể cả hạn chờ 0', async () => {
    const m = new KeyedMutex();
    await expect(m.runExclusive('k', () => Promise.resolve(1), 0)).resolves.toBe(1);
  });
});
