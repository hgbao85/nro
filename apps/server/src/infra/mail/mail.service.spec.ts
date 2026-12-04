// MailService với một SMTP giả chỉ nghe 127.0.0.1 (giống Mailpit của docker-compose, A-63). Không cần Docker.
// DNS được giả lập như Windows 11 (QA-P1-07): máy chủ DNS không biết `localhost`, dns.lookup trả `::1` trước.
import { randomUUID } from 'node:crypto';
import dns from 'node:dns';
import { createServer, type Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config/load-config';
import { MailService } from './mail.service';

interface FakeSmtp {
  port: number;
  lines: string[];
  close: () => Promise<void>;
}

/** SMTP tối giản: 250 cho mọi lệnh, 354 cho DATA, 221 cho QUIT; ghi lại các dòng nội dung thư. */
async function startFakeSmtp(): Promise<FakeSmtp> {
  const lines: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    let pending = '';
    let inData = false;
    socket.write('220 fake-smtp ESMTP\r\n');
    socket.on('data', (chunk: string) => {
      pending += chunk;
      for (let end = pending.indexOf('\r\n'); end >= 0; end = pending.indexOf('\r\n')) {
        const line = pending.slice(0, end);
        pending = pending.slice(end + 2);
        if (inData) {
          if (line === '.') {
            inData = false;
            socket.write('250 2.0.0 queued\r\n');
          } else lines.push(line);
          continue;
        }
        const verb = line.slice(0, 4).toUpperCase();
        if (verb === 'DATA') {
          inData = true;
          socket.write('354 go ahead\r\n');
        } else if (verb === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('SMTP giả không có cổng');
  return {
    port: address.port,
    lines,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}

type ResolveCallback = (err: NodeJS.ErrnoException | null, addresses: string[]) => void;
type LookupAllCallback = (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void;

/** Giả lập thứ tự phân giải của Windows 11: resolve4/resolve6 ENOTFOUND, dns.lookup → [::1, 127.0.0.1]. */
function simulateWindowsLocalhostDns() {
  const resolveNotFound = ((_host: string, callback: ResolveCallback) => {
    setImmediate(() => callback(Object.assign(new Error('ENOTFOUND localhost'), { code: dns.NOTFOUND }), []));
  }) as unknown as dns.Resolver['resolve4'];
  vi.spyOn(dns.Resolver.prototype, 'resolve4').mockImplementation(resolveNotFound);
  vi.spyOn(dns.Resolver.prototype, 'resolve6').mockImplementation(resolveNotFound);
  return vi.spyOn(dns, 'lookup').mockImplementation(((
    _host: string,
    _options: unknown,
    callback: LookupAllCallback,
  ) => {
    setImmediate(() =>
      callback(null, [
        { address: '::1', family: 6 },
        { address: '127.0.0.1', family: 4 },
      ]),
    );
  }) as unknown as typeof dns.lookup);
}

describe('MailService', () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it('SMTP_HOST=localhost tới được SMTP chỉ nghe 127.0.0.1 dù localhost phân giải ra ::1 trước (QA-P1-07)', async () => {
    const smtp = await startFakeSmtp();
    cleanups.push(smtp.close);
    const lookup = simulateWindowsLocalhostDns();
    const mail = new MailService(loadConfig({ SMTP_HOST: 'localhost', SMTP_PORT: String(smtp.port) }));
    cleanups.push(() => mail.onApplicationShutdown());

    const subject = `Kiem tra ${randomUUID()}`;
    const sent = await mail.send({ to: 'someone@example.test', subject, text: 'Noi dung kiem tra.' });

    expect(sent.messageId.length).toBeGreaterThan(0);
    expect(smtp.lines).toContain(`Subject: ${subject}`);
    expect(lookup).not.toHaveBeenCalled(); // nodemailer nhận thẳng IP, không tự phân giải localhost
  });

  it('SMTP không nghe → send reject (nơi gọi tự xử lý, ví dụ quên mật khẩu vẫn trả 200)', async () => {
    const smtp = await startFakeSmtp();
    const closedPort = smtp.port;
    await smtp.close();
    const mail = new MailService(loadConfig({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(closedPort) }));
    cleanups.push(() => mail.onApplicationShutdown());

    await expect(mail.send({ to: 'someone@example.test', subject: 'x', text: 'y' })).rejects.toMatchObject({
      code: 'ESOCKET',
      message: expect.stringContaining('ECONNREFUSED'),
    });
  });
});
