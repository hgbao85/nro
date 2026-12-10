// `chat:send { channel: 'map', text }` (PROTOCOL.md mục 5.5; D-11): chạy sau cổng trạng thái, cửa sổ trượt 5 tin / 10 s
// trên entity và zod của InboundPipeline. ChatService chuẩn hoá, kiểm độ dài và phát tới room của khu; kết quả trả
// qua ack (không ack: lỗi đi qua `error` ≤ 1/s/mã, ok không gửi gì). CHAT_EMPTY/CHAT_TOO_LONG không tính vi phạm.
import type { ChatService } from '../../chat';
import type { GameClock } from '../../world';
import { type C2SHandler, respond } from '../c2s-handler';

export interface ChatSendDeps {
  chat: Pick<ChatService, 'sendMap'>;
  clock: GameClock;
}

export function createChatSendHandler(deps: ChatSendDeps): C2SHandler<'chat:send'> {
  return (session, payload, ack) =>
    respond(session, 'chat:send', ack, deps.chat.sendMap(session.entity, payload.text), deps.clock.now());
}
