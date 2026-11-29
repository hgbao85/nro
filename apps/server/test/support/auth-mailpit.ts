// Đọc thư trong Mailpit qua API (http://localhost:8025/api/v1) cho test quên mật khẩu (NT1-11). Mailpit dùng chung
// giữa nhiều lượt test nên luôn tìm theo người nhận (email ngẫu nhiên của từng test).
import { z } from 'zod';
import { waitFor } from './wait-for';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

const searchSchema = z.object({
  messages: z.array(z.object({ ID: z.string(), Created: z.string(), To: z.array(z.object({ Address: z.string() })) })),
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

/** Chờ tới khi có ít nhất `count` thư gửi `to`, trả thư mới nhất. */
export async function waitForMessage(to: string, timeoutMs = 5000, count = 1): Promise<MailpitMessage> {
  let latestId: string | undefined;
  await waitFor(
    async () => {
      const list = await listFor(to);
      latestId = [...list].sort((a, b) => b.Created.localeCompare(a.Created))[0]?.ID;
      return list.length >= count;
    },
    timeoutMs,
    150,
  );
  const res = await fetch(`${MAILPIT_URL}/api/v1/message/${latestId ?? ''}`);
  const msg = messageSchema.parse(await res.json());
  return { id: latestId ?? '', subject: msg.Subject, text: msg.Text };
}

/** Token 43 ký tự base64url trong link `${PUBLIC_APP_URL}/reset-password?token=...`. */
export function resetLinkOf(text: string): { link: string; token: string } {
  const m = /(\S+\/reset-password\?token=([A-Za-z0-9_-]+))/.exec(text);
  if (m === null) throw new Error('thư không có link đặt lại mật khẩu');
  return { link: m[1] ?? '', token: m[2] ?? '' };
}
