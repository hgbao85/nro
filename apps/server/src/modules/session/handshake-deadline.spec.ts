// A-196: mọi lần chờ của handshake đi qua hạn tổng; quá hạn → INTERNAL, lỗi của promise gốc giữ nguyên.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHandshakeDeadline } from './handshake-deadline';
import { HandshakeRejection } from './handshake-rejection';

const clock = { now: (): number => Date.now() };

describe('createHandshakeDeadline', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('trả giá trị khi promise xong trước hạn; lỗi của promise giữ nguyên', async () => {
    const d = createHandshakeDeadline(clock, 1_000);
    await expect(d.run(Promise.resolve(7), 'a')).resolves.toBe(7);
    const own = new HandshakeRejection('RATE_LIMITED', 500);
    await expect(d.run(Promise.reject(own), 'b')).rejects.toBe(own);
  });

  it('promise treo → HandshakeRejection INTERNAL đúng lúc hết hạn tổng', async () => {
    const d = createHandshakeDeadline(clock, 8_000);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(d.remainingMs()).toBe(5_000);
    const hung = d.run(new Promise<never>(() => undefined), 'load');
    const outcome = hung.then(
      () => 'resolved',
      (err: unknown) => (err instanceof HandshakeRejection ? err.code : 'other'),
    );
    await vi.advanceTimersByTimeAsync(4_999);
    expect(d.expired()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(outcome).resolves.toBe('INTERNAL');
    expect(d.expired()).toBe(true);
  });

  it('đã hết hạn: lần chờ kế tiếp hết hạn sau 1 ms', async () => {
    const d = createHandshakeDeadline(clock, 10);
    await vi.advanceTimersByTimeAsync(20);
    const p = d.run(new Promise<never>(() => undefined), 'late').catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBeInstanceOf(HandshakeRejection);
  });
});
