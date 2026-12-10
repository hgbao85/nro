// Đọc thư từ Mailpit (D-03; API http://localhost:8025/api/v1, cùng biến MAILPIT_URL với test integration server).
// Mailpit dùng chung cho mọi lượt test trên máy, nên luôn lọc theo địa chỉ người nhận duy nhất của spec.
import { isRecord, readArray, readString } from './json';

const MAILPIT_URL = (process.env.MAILPIT_URL ?? 'http://localhost:8025').replace(/\/+$/, '');
const RESET_LINK_REGEX = /https?:\/\/[^\s"'<>]+\/reset-password\?token=[A-Za-z0-9_-]{43}/;

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`${MAILPIT_URL}/api/v1${path}`);
  if (!res.ok) throw new Error(`Mailpit ${path}: HTTP ${res.status}`);
  return (await res.json()) as unknown;
}

function sentTo(message: unknown, address: string): boolean {
  const to = isRecord(message) ? message.To : undefined;
  return Array.isArray(to) && to.some((r) => isRecord(r) && r.Address === address);
}

/** ID thư mới nhất gửi tới `address` (Mailpit trả kết quả tìm kiếm mới nhất trước), hoặc `null`. */
async function latestMessageId(address: string): Promise<string | null> {
  const query = encodeURIComponent(`to:"${address}"`);
  const list = await getJson(`/search?query=${query}&limit=20`);
  const match = readArray(list, 'messages').find((m) => sentTo(m, address));
  return match === undefined ? null : readString(match, 'ID');
}

/** Chờ thư đặt lại mật khẩu tới `address` rồi trả link `${PUBLIC_APP_URL}/reset-password?token=…` trong thư. */
export async function waitForResetLink(address: string, timeoutMs = 60_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const id = await latestMessageId(address);
    if (id !== null) {
      const message = await getJson(`/message/${encodeURIComponent(id)}`);
      const text = `${readString(message, 'Text')}\n${isRecord(message) ? String(message.HTML ?? '') : ''}`;
      const link = RESET_LINK_REGEX.exec(text)?.[0];
      if (link === undefined) throw new Error(`Thư gửi ${address} không có link đặt lại mật khẩu`);
      return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Không có thư nào gửi tới ${address} trong ${timeoutMs} ms`);
}
