// Số byte trên dây của một packet engine.io đi qua WebSocket (PROTOCOL.md mục 6.7, P1-35). Một công thức duy nhất cho
// metrics dev của server, `tools/load-bot` và test integration, nên hai đầu đếm cùng một đơn vị:
// - payload khung WebSocket: gói văn bản = 1 ký tự loại packet engine.io ('4' message, '2' ping, '3' pong…) + chuỗi
//   mã hoá UTF-8; gói nhị phân (GĐ1 không dùng) đi nguyên khung, không có ký tự loại; packet không có data = 1 byte;
// - cộng header khung WebSocket: 2 byte khi payload ≤ 125, 4 byte khi ≤ 65 535, còn lại 10 byte; khung client → server
//   luôn có thêm 4 byte mask (RFC 6455 mục 5.2, 5.3).
// Không tính TCP/IP, TLS hay header HTTP của long-polling (socket polling được đếm như thể đi WebSocket).
// TS thuần, không dùng Buffer (packages/shared không phụ thuộc Node/DOM).

/** Payload ≤ giá trị này: header WebSocket 2 byte (độ dài 7 bit). */
export const WS_SMALL_PAYLOAD_MAX = 125;
/** Payload ≤ giá trị này (và > 125): header 4 byte (độ dài 16 bit); lớn hơn: 10 byte (độ dài 64 bit). */
export const WS_MEDIUM_PAYLOAD_MAX = 65_535;
/** Khoá mask bắt buộc ở mọi khung client → server. */
export const WS_MASK_BYTES = 4;

const WS_HEADER_SMALL = 2;
const WS_HEADER_MEDIUM = 4;
const WS_HEADER_LARGE = 10;
/** Ký tự loại packet engine.io đứng đầu mọi gói văn bản. */
const ENGINE_TYPE_CHAR_BYTES = 1;

/** Độ dài UTF-8 của chuỗi JS: cặp surrogate hợp lệ = 4 byte, surrogate lẻ = 3 byte (U+FFFD, như Buffer của Node). */
export function utf8ByteLength(s: string): number {
  let bytes = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/** Header khung WebSocket cho payload `payloadBytes` byte; `masked` = khung client → server. */
export function wsFrameHeaderBytes(payloadBytes: number, masked: boolean): number {
  let header = WS_HEADER_LARGE;
  if (payloadBytes <= WS_SMALL_PAYLOAD_MAX) header = WS_HEADER_SMALL;
  else if (payloadBytes <= WS_MEDIUM_PAYLOAD_MAX) header = WS_HEADER_MEDIUM;
  return masked ? header + WS_MASK_BYTES : header;
}

function binaryLength(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null;
  const length: unknown = Reflect.get(data, 'byteLength');
  return typeof length === 'number' && Number.isFinite(length) && length >= 0 ? length : null;
}

/** Payload WebSocket của một packet engine.io theo `packet.data` (chuỗi, nhị phân có `byteLength`, hoặc không có). */
export function enginePayloadBytes(data: unknown): number {
  if (typeof data === 'string') return ENGINE_TYPE_CHAR_BYTES + utf8ByteLength(data);
  return binaryLength(data) ?? ENGINE_TYPE_CHAR_BYTES;
}

/**
 * Byte trên dây của một packet engine.io (`packet.data` của sự kiện `packetCreate`/`packet`): payload + header khung
 * WebSocket. `masked` = true cho chiều client → server.
 */
export function engineFrameBytes(data: unknown, masked: boolean): number {
  const payload = enginePayloadBytes(data);
  return wsFrameHeaderBytes(payload, masked) + payload;
}
