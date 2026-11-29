// Thư đặt lại mật khẩu (PROTOCOL.md mục 10.5, MASTER_SPEC.md Phần 3): link `${PUBLIC_APP_URL}/reset-password?token=…`
// tới màn đặt lại của client. Chỉ văn bản thuần, không HTML.
import type { MailMessage } from '../../infra/mail/mail.service';

export const RESET_PASSWORD_PATH = '/reset-password';
export const PASSWORD_RESET_MAIL_SUBJECT = 'Đặt lại mật khẩu Dragon World';

/** Token là base64url nên an toàn trong query string, không cần mã hoá thêm. */
export const passwordResetLink = (publicAppUrl: string, token: string): string =>
  `${publicAppUrl.replace(/\/+$/, '')}${RESET_PASSWORD_PATH}?token=${token}`;

export function buildPasswordResetMail(to: string, link: string, ttlMin: number): MailMessage {
  const text = [
    'Xin chào,',
    '',
    'Có yêu cầu đặt lại mật khẩu cho tài khoản Dragon World gắn với email này.',
    `Mở liên kết sau để đặt mật khẩu mới (hiệu lực trong ${ttlMin} phút, chỉ dùng được một lần):`,
    '',
    link,
    '',
    'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
    '',
    'Dragon World',
  ].join('\n');
  return { to, subject: PASSWORD_RESET_MAIL_SUBJECT, text };
}
