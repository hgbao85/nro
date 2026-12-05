// Handler của từng event C→S sau khi qua middleware (PROTOCOL.md mục 3.4 bước 6): chỉ nhận dữ liệu đã parse bằng zod.
// `C2S_HANDLERS` là token DI (session.module đăng ký `move:input`, `map:ready`, `time:ping`; P1-31 thêm `chat:send`).
import type { Ack, AckCallback, C2SEventName, ClientToServerEvents } from '@dw/shared';
import type { SocketSession } from './socket-session';
import { SOCKET_ERROR_MESSAGE } from './socket-messages';

export type C2SPayload<K extends C2SEventName> = Parameters<ClientToServerEvents[K]>[0];
export type C2SHandler<K extends C2SEventName> = (
  session: SocketSession,
  payload: C2SPayload<K>,
  ack: AckCallback | undefined,
) => void;
export type C2SHandlerMap = Partial<{ [K in C2SEventName]: C2SHandler<K> }>;

export const C2S_HANDLERS = Symbol('C2S_HANDLERS');

/**
 * Trả kết quả: có ack → `ack(res)`; không ack mà lỗi → `error` (≤ 1/s/mã, không tính vi phạm: mã vi phạm luôn đi qua
 * SessionDiscipline.reject); không ack mà ok → không gửi gì.
 */
export function respond(
  session: SocketSession,
  event: C2SEventName,
  ack: AckCallback | undefined,
  res: Ack,
  nowMs: number,
): void {
  if (ack !== undefined) {
    ack(res);
    return;
  }
  if (res.ok || !session.errors.shouldEmit(res.code, nowMs)) return;
  session.socket.emit('error', { code: res.code, message: SOCKET_ERROR_MESSAGE[res.code], event });
}
