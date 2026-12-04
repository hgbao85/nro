import { describe, expect, it } from 'vitest';
import { isLocalhost, SMTP_LOCALHOST_IPV4, smtpTransportOptions } from './smtp-transport-options';

describe('smtpTransportOptions (QA-P1-07)', () => {
  it.each(['localhost', 'LOCALHOST', 'Localhost', 'localhost.', ' localhost '])(
    'SMTP_HOST=%j → nối 127.0.0.1, TLS vẫn theo localhost',
    (host) => {
      const options = smtpTransportOptions({ SMTP_HOST: host, SMTP_PORT: 1025 });
      expect(options.host).toBe(SMTP_LOCALHOST_IPV4);
      expect(options.tls).toEqual({ servername: 'localhost' });
      expect(options.port).toBe(1025);
      expect(options.secure).toBe(false);
    },
  );

  it.each(['127.0.0.1', '::1', 'smtp.example', 'mail.localhost', 'localhost.example', 'mailpit'])(
    'SMTP_HOST=%j giữ nguyên, không ghi đè tls',
    (host) => {
      const options = smtpTransportOptions({ SMTP_HOST: host, SMTP_PORT: 587 });
      expect(options.host).toBe(host);
      expect('tls' in options).toBe(false);
      expect(options.secure).toBe(false);
    },
  );

  it('cổng 465 → SMTPS (secure); localhost vẫn giữ SNI localhost', () => {
    expect(smtpTransportOptions({ SMTP_HOST: 'smtp.example', SMTP_PORT: 465 }).secure).toBe(true);
    const local = smtpTransportOptions({ SMTP_HOST: 'localhost', SMTP_PORT: 465 });
    expect(local).toMatchObject({ host: SMTP_LOCALHOST_IPV4, secure: true, tls: { servername: 'localhost' } });
  });

  it('giữ các timeout kết nối', () => {
    expect(smtpTransportOptions({ SMTP_HOST: 'localhost', SMTP_PORT: 1025 })).toMatchObject({
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10_000,
    });
  });

  it('isLocalhost chỉ nhận đúng tên localhost', () => {
    expect(isLocalhost('localhost')).toBe(true);
    expect(isLocalhost('localhost..')).toBe(false);
    expect(isLocalhost('my-localhost')).toBe(false);
    expect(isLocalhost('')).toBe(false);
  });
});
