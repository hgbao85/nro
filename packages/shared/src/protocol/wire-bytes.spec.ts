import { describe, expect, it } from 'vitest';
import {
  enginePayloadBytes,
  engineFrameBytes,
  utf8ByteLength,
  WS_MEDIUM_PAYLOAD_MAX,
  WS_SMALL_PAYLOAD_MAX,
  wsFrameHeaderBytes,
} from './wire-bytes';

/** Độ dài UTF-8 tham chiếu của môi trường chạy test (TextEncoder), chỉ dùng để đối chiếu. */
const reference = (s: string): number => new TextEncoder().encode(s).length;

describe('utf8ByteLength', () => {
  it.each<[string, string]>([
    ['ASCII', '42/game,["move:input",[1,15]]'],
    ['tiếng Việt có dấu (2 và 3 byte)', 'Xin chào, đường làng sáng sớm ở Làng Bình Minh'],
    ['emoji (cặp surrogate = 4 byte)', 'gặp nhau 🐉🌅 nhé'],
    ['chuỗi rỗng', ''],
  ])('%s: khớp TextEncoder', (_label, s) => {
    expect(utf8ByteLength(s)).toBe(reference(s));
  });

  it('surrogate lẻ = 3 byte (U+FFFD), không đọc lố cuối chuỗi', () => {
    expect(utf8ByteLength('\ud83d')).toBe(3);
    expect(utf8ByteLength('a\udc00b')).toBe(5);
    expect(utf8ByteLength('\ud83dx')).toBe(4);
  });
});

describe('wsFrameHeaderBytes (RFC 6455 mục 5.2)', () => {
  it.each<[number, boolean, number]>([
    [0, false, 2],
    [WS_SMALL_PAYLOAD_MAX, false, 2],
    [WS_SMALL_PAYLOAD_MAX + 1, false, 4],
    [WS_MEDIUM_PAYLOAD_MAX, false, 4],
    [WS_MEDIUM_PAYLOAD_MAX + 1, false, 10],
    [WS_SMALL_PAYLOAD_MAX, true, 6],
    [WS_SMALL_PAYLOAD_MAX + 1, true, 8],
    [WS_MEDIUM_PAYLOAD_MAX + 1, true, 14],
  ])('payload %i, mask %s → %i byte', (payload, masked, header) => {
    expect(wsFrameHeaderBytes(payload, masked)).toBe(header);
  });
});

describe('engineFrameBytes (PROTOCOL.md mục 6.7)', () => {
  it('gói văn bản: 1 ký tự loại packet + UTF-8 + header', () => {
    const data = '2/game,["move:input",[12345,1]]'; // 31 ký tự ASCII → payload 32
    expect(enginePayloadBytes(data)).toBe(32);
    expect(engineFrameBytes(data, true)).toBe(32 + 6);
    expect(engineFrameBytes(data, false)).toBe(32 + 2);
  });

  it('ranh giới header tính trên payload (đã gồm ký tự loại packet)', () => {
    expect(engineFrameBytes('x'.repeat(WS_SMALL_PAYLOAD_MAX - 1), false)).toBe(WS_SMALL_PAYLOAD_MAX + 2);
    expect(engineFrameBytes('x'.repeat(WS_SMALL_PAYLOAD_MAX), false)).toBe(WS_SMALL_PAYLOAD_MAX + 1 + 4);
    expect(engineFrameBytes('x'.repeat(WS_MEDIUM_PAYLOAD_MAX - 1), false)).toBe(WS_MEDIUM_PAYLOAD_MAX + 4);
    expect(engineFrameBytes('x'.repeat(WS_MEDIUM_PAYLOAD_MAX), false)).toBe(WS_MEDIUM_PAYLOAD_MAX + 1 + 10);
  });

  it('chữ nhiều byte đẩy payload qua ngưỡng 125', () => {
    const text = 'đ'.repeat(62); // 124 byte UTF-8 → payload 125
    expect(engineFrameBytes(text, false)).toBe(125 + 2);
    expect(engineFrameBytes(`${text}a`, false)).toBe(126 + 4);
  });

  it('ping/pong không có data: 1 byte payload (server → client 3 byte, client → server 7 byte)', () => {
    expect(engineFrameBytes(undefined, false)).toBe(3);
    expect(engineFrameBytes(undefined, true)).toBe(7);
    expect(engineFrameBytes(null, false)).toBe(3);
  });

  it('nhị phân: nguyên byteLength, không có ký tự loại packet', () => {
    expect(engineFrameBytes(new Uint8Array(10), false)).toBe(12);
    expect(engineFrameBytes(new ArrayBuffer(200), true)).toBe(208);
    expect(engineFrameBytes({ byteLength: -1 }, false)).toBe(3);
  });
});
