// Làm sạch chat dùng chung client (trước khi gửi) và server (nguồn sự thật) — PROTOCOL.md mục 11.4, A-103, D-11.
import { CHAT_MAX_LEN } from '../constants';
import type { ChatTextErrorCode } from './codes';

/**
 * Surrogate lẻ (loại Cs; với cờ u, \p{Cs} chỉ khớp nửa cặp đứng một mình, cặp hợp lệ như emoji giữ nguyên) bị bỏ cùng
 * ký tự điều khiển: JSON mã hoá mỗi cái 6 byte, bỏ đi thì mỗi code point tối đa 4 byte trong khung `chat:send` (A-352).
 */
export function normalizeChatText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\r\n\t]/g, ' ') // xuống dòng, tab → khoảng trắng
    .replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '') // ký tự điều khiển, zero-width, đảo chiều RTL/LTR, surrogate lẻ
    .replace(/(\p{M}{2})\p{M}+/gu, '$1') // tối đa 2 dấu kết hợp liên tiếp (chống zalgo)
    .replace(/\s+/g, ' ')
    .trim();
}

/** Độ dài đếm theo code point (không theo code unit UTF-16). */
export const chatLength = (s: string): number => [...s].length;

export type ChatTextResult = { ok: true; text: string } | { ok: false; code: ChatTextErrorCode };

/** Chuẩn hoá rồi kiểm độ dài: rỗng → CHAT_EMPTY, quá `maxLen` code point → CHAT_TOO_LONG (không tính vi phạm). */
export function checkChatText(raw: string, maxLen: number = CHAT_MAX_LEN): ChatTextResult {
  const text = normalizeChatText(raw);
  const len = chatLength(text);
  if (len === 0) return { ok: false, code: 'CHAT_EMPTY' };
  if (len > maxLen) return { ok: false, code: 'CHAT_TOO_LONG' };
  return { ok: true, text };
}
