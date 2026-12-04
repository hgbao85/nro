// Tuỳ chọn transport SMTP của nodemailer (ARCHITECTURE.md mục 15.1, QA-P1-07).
//
// nodemailer tự phân giải host (resolve4 → resolve6 → dns.lookup) rồi nối tới đúng MỘT địa chỉ bằng IP, nên không
// được hưởng cơ chế thử lần lượt các địa chỉ (autoSelectFamily) của net.connect như fetch, ioredis. Máy chủ DNS không
// trả lời `localhost` (RFC 6761), nên nodemailer rơi về dns.lookup và lấy địa chỉ đầu theo thứ tự của hệ điều hành:
// Windows 11 trả `::1` trước, còn Mailpit của docker-compose chỉ bind 127.0.0.1 (A-63) → `ECONNREFUSED ::1:1025`.
// Sửa: `localhost` nối thẳng 127.0.0.1, đúng ưu tiên IPv4 mà nodemailer vẫn áp cho mọi tên DNS trả lời được (resolve4
// trước). TLS (SMTPS cổng 465 hoặc STARTTLS) vẫn gửi SNI và kiểm chứng chỉ theo `localhost` nhờ `tls.servername`.
// Host khác (IP, tên SMTP thật ở production) giữ nguyên.
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import type { AppConfig } from '../config/app-config';

const SMTPS_PORT = 465;
const LOCALHOST = 'localhost';
export const SMTP_LOCALHOST_IPV4 = '127.0.0.1';

/** `localhost`, không phân biệt hoa thường, cho phép dấu chấm cuối (FQDN). */
export function isLocalhost(host: string): boolean {
  return /^localhost\.?$/i.test(host.trim());
}

export function smtpTransportOptions(config: Pick<AppConfig, 'SMTP_HOST' | 'SMTP_PORT'>): SMTPTransport.Options {
  const loopback = isLocalhost(config.SMTP_HOST);
  return {
    host: loopback ? SMTP_LOCALHOST_IPV4 : config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_PORT === SMTPS_PORT,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10_000,
    ...(loopback ? { tls: { servername: LOCALHOST } } : {}),
  };
}
