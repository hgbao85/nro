import { describe, expect, it } from 'vitest';
import { maskTerm, normalizeText, normalizeWithLines, splitWords } from './normalize.mjs';

describe('normalizeText (LEGAL.md mục 2)', () => {
  it('bỏ dấu tiếng Việt và đổi đ/Đ thành d', () => {
    expect(normalizeText('Đường Đi Bộ')).toBe('duongdibo');
    expect(normalizeText('Làng Bình Minh')).toBe('langbinhminh');
    expect(normalizeText('Đồng Cỏ Gió')).toBe('dongcogio');
  });

  it('cho cùng kết quả với chuỗi NFC và NFD', () => {
    const nfc = 'Tiếng Việt'.normalize('NFC');
    const nfd = 'Tiếng Việt'.normalize('NFD');
    expect(nfc).not.toBe(nfd);
    expect(normalizeText(nfc)).toBe('tiengviet');
    expect(normalizeText(nfd)).toBe('tiengviet');
  });

  it('không phân biệt hoa thường', () => {
    expect(normalizeText('HeLLo WORLD')).toBe('helloworld');
  });

  it('bỏ gạch ngang, gạch dưới, dấu chấm và mọi khoảng trắng kể cả xuống dòng', () => {
    expect(normalizeText('a-b_c.d e\tf\r\ng\n\nh')).toBe('abcdefgh');
  });

  it('bỏ cả dấu gạch Unicode và ký tự vô hình (zero-width, BOM)', () => {
    expect(normalizeText('a–b—c​d﻿e f')).toBe('abcdef');
  });

  it('giữ các dấu câu khác (chúng vẫn ngăn cách hai từ)', () => {
    expect(normalizeText('a/b,c:d;e')).toBe('a/b,c:d;e');
  });

  it('bỏ dấu sinh ra khi đổi chữ thường', () => {
    expect(normalizeText('İstanbul')).toBe('istanbul');
  });
});

describe('normalizeWithLines', () => {
  it('ánh xạ từng ký tự đã chuẩn hoá về đúng dòng gốc', () => {
    const { text, lines } = normalizeWithLines('ab\ncd\n\n e-f');
    expect(text).toBe('abcdef');
    expect(lines).toEqual([1, 1, 2, 2, 4, 4]);
  });

  it('đếm dòng đúng với CRLF', () => {
    expect(normalizeWithLines('a\r\nb\r\nc').lines).toEqual([1, 2, 3]);
  });
});

describe('splitWords (Danh sách B)', () => {
  it('tách theo ký tự không phải chữ/số', () => {
    expect(splitWords('foo bar-baz_qux.zip/x')).toEqual(['foo', 'bar', 'baz', 'qux', 'zip', 'x']);
  });

  it('tách camelCase, PascalCase và chữ viết hoa liền', () => {
    expect(splitWords('fooBar BazQux HTTPServer myAPIKit')).toEqual([
      'foo',
      'bar',
      'baz',
      'qux',
      'http',
      'server',
      'my',
      'api',
      'kit',
    ]);
  });

  it('tách chỗ chữ gặp số và trả về chữ thường', () => {
    expect(splitWords('abc2Def UPPER_CASE')).toEqual(['abc', '2', 'def', 'upper', 'case']);
  });

  it('giữ nguyên chữ có dấu trong một từ', () => {
    expect(splitWords('Nhân Tộc')).toEqual(['nhân', 'tộc']);
  });
});

describe('maskTerm', () => {
  it('chỉ giữ chữ đầu và chữ cuối', () => {
    expect(maskTerm('abcdef')).toBe('a****f');
    expect(maskTerm('abc')).toBe('a*c');
    expect(maskTerm('ab')).toBe('**');
  });
});
