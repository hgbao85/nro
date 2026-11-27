import { describe, expect, it } from 'vitest';
import { clientIp, normalizeIp } from './client-ip';

describe('client-ip', () => {
  it('chuẩn hoá IPv4-mapped, giữ IPv6 thật', () => {
    expect(normalizeIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('::1')).toBe('::1');
    expect(normalizeIp('2001:DB8::1')).toBe('2001:db8::1');
  });

  it('chỉ đọc socket TCP, không đọc X-Forwarded-For (AR-17)', () => {
    expect(clientIp({ socket: { remoteAddress: '10.1.2.3' } } as never)).toBe('10.1.2.3');
    expect(clientIp({ socket: {} } as never)).toBe('unknown');
  });
});
