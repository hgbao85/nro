import { describe, expect, it } from 'vitest';
import { describeError } from './describe-error';

describe('describeError', () => {
  it('message, mã hệ thống, AggregateError rỗng message, giá trị lạ', () => {
    expect(describeError(new Error('boom'))).toBe('boom');
    const refused = Object.assign(new Error(''), { code: 'ECONNREFUSED' });
    expect(describeError(refused)).toBe('ECONNREFUSED');
    expect(describeError(new AggregateError([refused, refused], ''))).toBe('ECONNREFUSED');
    expect(describeError(new TypeError(''))).toBe('TypeError');
    expect(describeError(42)).toBe('unknown');
  });
});
