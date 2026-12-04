// P1-16: MailService → SMTP Mailpit, đọc lại thư qua API Mailpit (http://localhost:8025/api/v1, D-03).
// Không đặt SMTP_HOST thì dùng mặc định `localhost`: kiểm luôn QA-P1-07 trên Mailpit thật (chỉ bind 127.0.0.1, A-63),
// kể cả khi `localhost` phân giải ra `::1` trước. Bản giả lập không cần Docker ở src/infra/mail/mail.service.spec.ts.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MailService } from '../src/infra/mail/mail.service';
import { createTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

/** Chỉ dùng trong test: gốc API Mailpit (mặc định cổng UI của docker-compose). */
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

const listSchema = z.object({
  messages: z.array(z.object({ ID: z.string(), Subject: z.string(), To: z.array(z.object({ Address: z.string() })) })),
});
const messageSchema = z.object({ Text: z.string(), From: z.object({ Address: z.string() }) });

async function findMessageId(to: string): Promise<string | null> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=100`);
  if (!res.ok) return null;
  const list = listSchema.parse(await res.json());
  return list.messages.find((m) => m.To.some((r) => r.Address === to))?.ID ?? null;
}

describe('MailService (Mailpit)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it('gửi thư và đọc được qua API Mailpit', async () => {
    const to = `mail-${randomUUID()}@example.test`;
    const subject = `Kiểm tra thư ${randomUUID().slice(0, 8)}`;
    const sent = await t.app.get(MailService).send({ to, subject, text: 'Nội dung kiểm tra MailService.' });
    expect(sent.messageId.length).toBeGreaterThan(0);

    let id: string | null = null;
    await waitFor(async () => (id = await findMessageId(to)) !== null, 5000, 200);
    const res = await fetch(`${MAILPIT_URL}/api/v1/message/${id ?? ''}`);
    expect(res.ok).toBe(true);
    const message = messageSchema.parse(await res.json());
    expect(message.Text).toContain('Nội dung kiểm tra MailService.');
    expect(message.From.Address).toBe('no-reply@dragonworld.local');
  });
});
