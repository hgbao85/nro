// Gửi `chat:send` và đọc ack (PROTOCOL.md mục 5.5, 3.2; D-11, D-29; AR-08): cổng gameplay đóng → `OFFLINE` ngay, không
// emit; hết ACK_TIMEOUT_MS → `TIMEOUT`; ack luôn được kiểm bằng `AckResultSchema` (sai dạng → `UNKNOWN`); mã lạ của
// server mới hơn → `UNKNOWN`. Promise giải quyết đúng một lần và không bao giờ tự gửi lại (TC-P1-CHAT-10).
import { ACK_TIMEOUT_MS, AckResultSchema, C2S_PAYLOAD_SCHEMAS, ErrorCode, type ChatSendPayload } from '@dw/shared';
import type { ChatSendResult, GameIoSocket } from './game-socket-types';

const ERROR_CODES: ReadonlySet<string> = new Set<string>(Object.values(ErrorCode));

export function isErrorCode(code: string): code is ErrorCode {
  return ERROR_CODES.has(code);
}

/** Ack thô → kết quả cho UI. `retryAfterMs` chỉ chép khi là số hữu hạn ≥ 0. */
export function chatAckResult(err: Error | null, res: unknown): ChatSendResult {
  if (err !== null) return { ok: false, code: 'TIMEOUT' };
  const parsed = AckResultSchema.safeParse(res);
  if (!parsed.success) return { ok: false, code: 'UNKNOWN' };
  const ack = parsed.data;
  if (ack.ok) return { ok: true };
  const code = isErrorCode(ack.code) ? ack.code : 'UNKNOWN';
  const retry = ack.retryAfterMs;
  return typeof retry === 'number' && Number.isFinite(retry) && retry >= 0
    ? { ok: false, code, retryAfterMs: retry }
    : { ok: false, code };
}

export function sendChatWithAck(
  io: Pick<GameIoSocket, 'emitWithAckTimeout'>,
  canSend: () => boolean,
  payload: ChatSendPayload,
  devValidate: boolean,
): Promise<ChatSendResult> {
  if (!canSend()) return Promise.resolve({ ok: false, code: 'OFFLINE' });
  if (devValidate) C2S_PAYLOAD_SCHEMAS['chat:send'].parse(payload); // ném lỗi: bug của client
  return new Promise<ChatSendResult>((resolve) => {
    let settled = false;
    io.emitWithAckTimeout('chat:send', payload, ACK_TIMEOUT_MS, (err, res) => {
      if (settled) return;
      settled = true;
      resolve(chatAckResult(err, res));
    });
  });
}
