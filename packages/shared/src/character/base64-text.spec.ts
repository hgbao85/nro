import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { decodeBase64Utf8 } from './base64-text';

const encode = (s: string): string => Buffer.from(s, 'utf8').toString('base64');

describe('decodeBase64Utf8', () => {
  it.each(['', 'a', 'ab', 'abc', 'Dragon World', 'Làng Bình Minh', 'Đồng Cỏ Gió', '😀 ✓', 'x'.repeat(100)])(
    'giải mã khớp Buffer: %s',
    (s) => {
      expect(decodeBase64Utf8(encode(s))).toBe(s);
    },
  );

  it('chấp nhận thiếu padding', () => {
    expect(decodeBase64Utf8(encode('ab').replace(/=+$/, ''))).toBe('ab');
  });

  it('ném lỗi với ký tự ngoài bảng chữ hoặc byte không phải UTF-8', () => {
    expect(() => decodeBase64Utf8('ab$c')).toThrow(SyntaxError);
    expect(() => decodeBase64Utf8('/w==')).toThrow(URIError); // byte 0xff
  });
});
