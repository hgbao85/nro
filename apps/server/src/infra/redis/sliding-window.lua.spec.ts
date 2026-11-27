import { describe, expect, it } from 'vitest';
import { buildRedisOptions } from './redis-options';
import { parseSlidingWindowReply, SLIDING_WINDOW_LUA } from './sliding-window.lua';

describe('sliding window script', () => {
  it('dùng đúng 4 lệnh của thuật toán (PROTOCOL.md mục 9)', () => {
    for (const cmd of ['ZREMRANGEBYSCORE', 'ZCARD', 'ZADD', 'PEXPIRE'])
      expect(SLIDING_WINDOW_LUA).toContain(`'${cmd}'`);
  });

  it('parse phản hồi hợp lệ', () => {
    expect(parseSlidingWindowReply([1, 3, 0])).toEqual({ allowed: true, count: 3, retryAfterMs: 0 });
    expect(parseSlidingWindowReply([0, 5, 1234])).toEqual({ allowed: false, count: 5, retryAfterMs: 1234 });
  });

  it('phản hồi lạ → throw', () => {
    expect(() => parseSlidingWindowReply('OK')).toThrow();
    expect(() => parseSlidingWindowReply([1, '2', 0])).toThrow();
    expect(() => parseSlidingWindowReply([1, 2])).toThrow();
  });
});

describe('buildRedisOptions (ARCHITECTURE.md mục 11.3)', () => {
  it('fail nhanh, không xếp hàng lệnh, backoff tối đa 5 s', () => {
    const o = buildRedisOptions();
    expect(o).toMatchObject({
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    expect(o.retryStrategy?.(1)).toBe(200);
    expect(o.retryStrategy?.(100)).toBe(5000);
  });
});
