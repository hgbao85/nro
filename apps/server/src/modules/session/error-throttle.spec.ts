// PROTOCOL.md mục 3.5: `error` tối đa 1 lần mỗi mã mỗi 1000 ms.
import { describe, expect, it } from 'vitest';
import { ErrorThrottle } from './error-throttle';

describe('ErrorThrottle', () => {
  it('1 lần mỗi mã mỗi giây, các mã độc lập', () => {
    const t = new ErrorThrottle();
    expect(t.shouldEmit('RATE_LIMITED', 0)).toBe(true);
    expect(t.shouldEmit('RATE_LIMITED', 999)).toBe(false);
    expect(t.shouldEmit('INVALID_PAYLOAD', 500)).toBe(true);
    expect(t.shouldEmit('RATE_LIMITED', 1_000)).toBe(true);
    expect(t.shouldEmit('RATE_LIMITED', 1_500)).toBe(false);
  });
});
