import { describe, expect, it } from 'vitest';
import { describeError, describeErrorKind } from './describe-error';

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

describe('describeErrorKind', () => {
  it('không bao giờ đưa message (có thể chứa email) vào log: chỉ tên lớp, code, responseCode', () => {
    const smtp = Object.assign(
      new Error("Can't send mail - all recipients were rejected: 550 5.1.1 <someone@example.test>: rejected"),
      { code: 'EENVELOPE', responseCode: 550 },
    );
    expect(describeErrorKind(smtp)).toBe('Error EENVELOPE 550');
    expect(describeErrorKind(new TypeError('a@b.test'))).toBe('TypeError');
    expect(describeErrorKind('a@b.test')).toBe('unknown');
  });
});
