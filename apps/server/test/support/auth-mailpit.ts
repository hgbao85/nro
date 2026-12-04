// Đọc thư trong Mailpit qua API (http://localhost:8025/api/v1) cho test quên mật khẩu (NT1-11). Mailpit dùng chung
// giữa nhiều lượt test nên luôn tìm theo người nhận (email ngẫu nhiên của từng test).
// Thư mới được nhận ra bằng ID (chụp tập ID trước khi gây ra thư), không bằng thời gian hay thứ tự danh sách: Mailpit
// trả `Created` dạng RFC3339Nano đã bỏ số 0 cuối ("…:22.9Z" là 900 ms, "…:22.911Z" là 911 ms) nên so chuỗi xếp sai
// thứ tự, và thứ tự danh sách không phải cam kết của API (QA-P1-08).
import { z } from 'zod';
import { waitFor } from './wait-for';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

const searchSchema = z.object({
  messages: z.array(z.object({ ID: z.string(), To: z.array(z.object({ Address: z.string() })) })),
});
const messageSchema = z.object({ Subject: z.string(), Text: z.string() });

export interface MailpitMessage {
  id: string;
  subject: string;
  text: string;
}

async function listFor(to: string): Promise<z.output<typeof searchSchema>['messages']> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=50`);
  if (!res.ok) return [];
  const list = searchSchema.parse(await res.json());
  return list.messages.filter((m) => m.To.some((r) => r.Address.toLowerCase() === to.toLowerCase()));
}

export async function countMessagesFor(to: string): Promise<number> {
  return (await listFor(to)).length;
}

/** Tập ID thư hiện có gửi `to`: chụp TRƯỚC khi gây ra thư mới, rồi truyền cho `waitForNewMessage`. */
export async function messageIdsFor(to: string): Promise<ReadonlySet<string>> {
  return new Set((await listFor(to)).map((m) => m.ID));
}

/**
 * Chờ thư mới gửi `to` (ID không có trong `known`) và trả đúng thư đó. Hơn một thư mới thì ném lỗi thay vì đoán thư
 * nào mới hơn: mỗi lần gọi chỉ được chờ thư của đúng một yêu cầu.
 */
export async function waitForNewMessage(
  to: string,
  known: ReadonlySet<string> = new Set<string>(),
  timeoutMs = 5000,
): Promise<MailpitMessage> {
  let fresh: string[] = [];
  await waitFor(
    async () => {
      fresh = (await listFor(to)).map((m) => m.ID).filter((id) => !known.has(id));
      return fresh.length > 0;
    },
    timeoutMs,
    150,
  );
  const [id] = fresh;
  if (id === undefined || fresh.length !== 1) throw new Error(`mong đợi 1 thư mới gửi ${to}, có ${fresh.length}`);
  const res = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  const msg = messageSchema.parse(await res.json());
  return { id, subject: msg.Subject, text: msg.Text };
}

/** Token 43 ký tự base64url trong link `${PUBLIC_APP_URL}/reset-password?token=...`. */
export function resetLinkOf(text: string): { link: string; token: string } {
  const m = /(\S+\/reset-password\?token=([A-Za-z0-9_-]+))/.exec(text);
  if (m === null) throw new Error('thư không có link đặt lại mật khẩu');
  return { link: m[1] ?? '', token: m[2] ?? '' };
}
