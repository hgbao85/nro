import { describe, expect, it, vi } from 'vitest';
import { withTimeout } from './with-timeout';

describe('withTimeout', () => {
  it('trả kết quả khi kịp, reject khi quá hạn, không để rejection gốc lơ lửng', async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
    vi.useFakeTimers();
    try {
      let rejectLate: (e: Error) => void = () => undefined;
      const late = new Promise<number>((_, reject) => (rejectLate = reject));
      const wrapped = withTimeout(late, 100);
      const assertion = expect(wrapped).rejects.toThrow('timeout after 100 ms');
      await vi.advanceTimersByTimeAsync(101);
      await assertion;
      rejectLate(new Error('late failure')); // đã có handler gắn sẵn → không thành unhandled rejection
    } finally {
      vi.useRealTimers();
    }
  });
});
