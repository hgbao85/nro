// Gửi một tin chat từ ô `chat-input` (P1-45, C5.1, PROTOCOL.md mục 5.5, D-11, D-29, A-307). Thuần TS trên store,
// không React: component chỉ gọi `submitChat` khi Enter hoặc bấm `chat-send`. Thứ tự chặn trước khi gửi:
// 1. chuẩn hoá + kiểm độ dài theo `limits.maxLen` (rỗng: chỉ kết thúc gõ; quá dài: thông báo, giữ focus);
// 2. đang chờ ack → bỏ (không gửi trùng);
// 3. chưa `active` hoặc chưa có socket → "Đang kết nối…", giữ chữ (cổng D-29, AR-08);
// 4. cửa sổ trượt cục bộ `rateCount` tin / `rateWindowMs` (từ `session:welcome.limits`) → đếm ngược, không emit;
// 5. ghi mốc gửi, `pending`, bỏ focus trừ chế độ cảm ứng (PC: Enter gửi xong trả điều khiển về nhân vật);
// 6. chờ ack: ok → xoá chữ nếu chưa sửa; lỗi → thông báo theo mã, giữ chữ. Không bao giờ tự gửi lại (TC-P1-CHAT-10).
// Tin của mình chỉ hiện khi `chat:message` về (đúng một lần, PROTOCOL.md mục 5.5).
import { checkChatText } from '@dw/shared';
import type { ChatSender, ChatSendResult, ConnectionState } from '../../net/game-socket-types';
import { CHAT_LOCAL_RATE_MARGIN_MS, trimSentAt, type ChatNoticeCode, type ChatStore } from '../../state/chat-store';

export interface ChatSubmitDeps {
  chat: ChatStore;
  sender: ChatSender | null;
  connection: () => ConnectionState;
  /** Đồng hồ của `sentAt` và `notice.until` (performance.now()). */
  now: () => number;
  /** Chế độ cảm ứng: giữ focus (bàn phím ảo) sau khi gửi. */
  keepFocus: boolean;
  blur: () => void;
}

type FailedResult = Extract<ChatSendResult, { ok: false }>;

/** Mã thông báo cho một ack lỗi (hoặc lỗi chỉ có ở client); mã lạ, `TIMEOUT`, `UNKNOWN` → "Không gửi được". */
export function noticeCodeForFailure(code: FailedResult['code']): ChatNoticeCode {
  switch (code) {
    case 'RATE_LIMITED':
    case 'CHAT_EMPTY':
    case 'CHAT_TOO_LONG':
      return code;
    case 'OFFLINE':
    case 'NOT_IN_GAME':
      return 'OFFLINE';
    default:
      return 'SEND_FAILED';
  }
}

function applyFailure(deps: ChatSubmitDeps, result: FailedResult): void {
  const chat = deps.chat.getState();
  const code = noticeCodeForFailure(result.code);
  if (code === 'RATE_LIMITED') {
    const wait = result.retryAfterMs ?? chat.limits.rateWindowMs;
    chat.setNotice({ code, until: deps.now() + wait + CHAT_LOCAL_RATE_MARGIN_MS });
  } else {
    chat.setNotice({ code, until: null });
  }
}

async function sendSafely(sender: ChatSender, text: string): Promise<ChatSendResult> {
  try {
    return await sender.sendChat(text);
  } catch {
    // Kiểm schema ở dev ném lỗi (lỗi của client): coi như không gửi được, không để `pending` treo.
    return { ok: false, code: 'UNKNOWN' };
  }
}

export async function submitChat(deps: ChatSubmitDeps): Promise<void> {
  const { chat, sender } = deps;
  const state = chat.getState();
  const raw = state.draft;

  const checked = checkChatText(raw, state.limits.maxLen);
  if (!checked.ok) {
    if (checked.code === 'CHAT_EMPTY') deps.blur();
    else state.setNotice({ code: 'CHAT_TOO_LONG', until: null });
    return;
  }
  if (state.pending) return;
  if (sender === null || deps.connection() !== 'active') {
    state.setNotice({ code: 'OFFLINE', until: null });
    return;
  }

  const now = deps.now();
  const { rateCount, rateWindowMs } = state.limits;
  const recent = trimSentAt(state.sentAt, now, rateWindowMs); // mốc cũ đúng `rateWindowMs` đã hết hạn (A-291)
  if (recent.length >= rateCount) {
    const oldest = recent[0] ?? now;
    state.setNotice({ code: 'RATE_LIMITED', until: oldest + rateWindowMs + CHAT_LOCAL_RATE_MARGIN_MS });
    return;
  }

  state.markSent(now);
  state.setPending(true);
  if (!deps.keepFocus) deps.blur();

  const generation = state.generation;
  const result = await sendSafely(sender, checked.text);
  const after = chat.getState();
  // Rời màn Game trong lúc chờ ack: store đã `reset()` cho phiên sau, kết quả của tin cũ không được ghi vào đó.
  if (after.generation !== generation) return;
  if (result.ok) {
    if (after.draft === raw) after.setDraft('');
    after.setNotice(null);
  } else {
    applyFailure(deps, result);
  }
  chat.getState().setPending(false);
}
