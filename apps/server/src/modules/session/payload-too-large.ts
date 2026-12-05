// Nhận diện transport bị đóng vì message vượt `maxHttpBufferSize` (PROTOCOL.md mục 3.6, A-213): chỉ với websocket —
// `ws` báo RangeError "Max payload size exceeded" (mã `WS_ERR_UNSUPPORTED_MESSAGE_LENGTH`, đóng 1009); engine.io 6.6
// bọc lại thành Error `TransportError` chỉ giữ chuỗi của lỗi gốc trong `message` (bản khác có thể lồng lỗi gốc trong
// `description`), rồi socket.io báo lý do `transport error`. Polling (HTTP 413) không phân biệt được với mất mạng thường.
import type { DisconnectReason } from 'socket.io';

const WS_TOO_BIG_CODE = 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH';
const WS_TOO_BIG_MESSAGE = 'Max payload size exceeded';
const CLOSE_MESSAGE_TOO_BIG = 1009;
const MAX_DEPTH = 4;

function statusCodeOf(value: object): unknown {
  for (const sym of Object.getOwnPropertySymbols(value)) {
    if (sym.description === 'status-code') return Reflect.get(value, sym);
  }
  return Reflect.get(value, 'closeCode') ?? Reflect.get(value, 'statusCode');
}

function isTooBig(value: unknown, depth: number): boolean {
  if (typeof value !== 'object' || value === null || depth > MAX_DEPTH) return false;
  if (Reflect.get(value, 'code') === WS_TOO_BIG_CODE || statusCodeOf(value) === CLOSE_MESSAGE_TOO_BIG) return true;
  const message: unknown = Reflect.get(value, 'message');
  if (typeof message === 'string' && message.includes(WS_TOO_BIG_MESSAGE)) return true;
  return ['description', 'cause', 'error'].some((key) => isTooBig(Reflect.get(value, key), depth + 1));
}

export function isPayloadTooLarge(reason: DisconnectReason, description: unknown): boolean {
  return reason === 'transport error' && isTooBig(description, 0);
}
