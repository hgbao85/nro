import { describe, expect, it } from 'vitest';
import { CHAT_MAX_LEN } from '../constants/net';
import { chatLength, checkChatText, normalizeChatText } from './chat-text';

describe('normalizeChatText', () => {
  it('giữ nguyên tin thường', () => {
    expect(normalizeChatText('Chào cả làng!')).toBe('Chào cả làng!');
  });

  it('đưa NFD về NFC', () => {
    const nfd = 'Chào cả làng!'.normalize('NFD');
    expect(nfd).not.toBe('Chào cả làng!');
    expect(normalizeChatText(nfd)).toBe('Chào cả làng!');
  });

  it('đổi xuống dòng và tab thành khoảng trắng rồi gộp', () => {
    expect(normalizeChatText('a\nb\tc\r\nd')).toBe('a b c d');
  });

  it('xoá ký tự điều khiển Cc', () => {
    expect(normalizeChatText('a\u0000b\u0007c\u007f')).toBe('abc');
  });

  it('xoá ký tự định dạng Cf: zero-width, đảo chiều, BOM, soft hyphen', () => {
    expect(normalizeChatText('a​b‍c')).toBe('abc');
    expect(normalizeChatText('‮abc‬')).toBe('abc');
    expect(normalizeChatText('﻿abc­')).toBe('abc');
  });

  it('xoá surrogate lẻ (Cs), giữ cặp surrogate hợp lệ (A-352)', () => {
    expect(normalizeChatText('a\uD800b\uDC00c')).toBe('abc');
    expect(normalizeChatText('\uDC00\uD800')).toBe(''); // hai nửa sai thứ tự: đều lẻ
    expect(normalizeChatText('x😀y')).toBe('x😀y');
    expect(normalizeChatText('😀'.slice(0, 1) + 'z')).toBe('z');
    expect(checkChatText('\uD800'.repeat(CHAT_MAX_LEN))).toEqual({ ok: false, code: 'CHAT_EMPTY' });
  });

  it('giữ tối đa 2 dấu kết hợp liên tiếp', () => {
    expect(normalizeChatText('x̀́̂̃̄y')).toBe('x̀́y');
    expect(normalizeChatText('x̀́y')).toBe('x̀́y');
  });

  it('gộp mọi khoảng trắng (kể cả Unicode) và trim', () => {
    expect(normalizeChatText('   a 　   b   ')).toBe('a b');
  });
});

describe('chatLength', () => {
  it('đếm theo code point', () => {
    expect(chatLength('😀')).toBe(1);
    expect('😀'.length).toBe(2);
    expect(chatLength('Lâm')).toBe(3);
  });
});

describe('checkChatText', () => {
  it('rỗng sau chuẩn hoá → CHAT_EMPTY', () => {
    expect(checkChatText('')).toEqual({ ok: false, code: 'CHAT_EMPTY' });
    expect(checkChatText('  \n\t​ ')).toEqual({ ok: false, code: 'CHAT_EMPTY' });
  });

  it('đúng 200 code point thì nhận, 201 → CHAT_TOO_LONG', () => {
    expect(checkChatText('a'.repeat(CHAT_MAX_LEN))).toEqual({ ok: true, text: 'a'.repeat(CHAT_MAX_LEN) });
    expect(checkChatText('a'.repeat(CHAT_MAX_LEN + 1))).toEqual({ ok: false, code: 'CHAT_TOO_LONG' });
    expect(checkChatText('😀'.repeat(CHAT_MAX_LEN)).ok).toBe(true);
    expect(checkChatText('😀'.repeat(CHAT_MAX_LEN + 1))).toEqual({ ok: false, code: 'CHAT_TOO_LONG' });
  });

  it('độ dài tính sau chuẩn hoá và theo giới hạn truyền vào', () => {
    expect(checkChatText(`  ${'b'.repeat(5)}  `, 5)).toEqual({ ok: true, text: 'bbbbb' });
    expect(checkChatText('bbbbbb', 5)).toEqual({ ok: false, code: 'CHAT_TOO_LONG' });
  });
});
