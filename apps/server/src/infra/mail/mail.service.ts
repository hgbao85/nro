// Gửi email qua SMTP (nodemailer): Mailpit khi dev (SMTP 1025, UI/API 8025), SMTP thật ở production (ARCHITECTURE.md mục 5).
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { type AppConfig, InjectConfig } from '../config/app-config';

export interface MailMessage {
  to: string;
  subject: string;
  text: string; // luôn có bản văn bản thuần
  html?: string;
}

export interface MailSendResult {
  messageId: string;
}

const SMTPS_PORT = 465;

@Injectable()
export class MailService implements OnApplicationShutdown {
  private readonly transporter: Transporter;

  constructor(@InjectConfig() private readonly config: AppConfig) {
    this.transporter = createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === SMTPS_PORT,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10_000,
    });
  }

  /** Reject khi SMTP lỗi; nơi gọi tự quyết định có báo lỗi cho người dùng hay không (vd. quên mật khẩu luôn trả 200). */
  async send(message: MailMessage): Promise<MailSendResult> {
    const info: { messageId: string } = await this.transporter.sendMail({
      from: this.config.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html === undefined ? {} : { html: message.html }),
    });
    return { messageId: info.messageId };
  }

  onApplicationShutdown(): void {
    this.transporter.close();
  }
}
