// PROTOCOL.md mục 2.1, 2.4: auth gồm token (còn sống ≥ 30 s), characterId, PROTOCOL_VERSION, clientVersion; sau
// AUTH_* thì ép refresh; refresh lỗi → promise bị từ chối (không có token rỗng).
import { PROTOCOL_VERSION } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildHandshakeAuth, SOCKET_TOKEN_MIN_VALIDITY_MS } from './handshake-auth';

const CHARACTER = '11111111-1111-4111-8111-111111111111';

describe('buildHandshakeAuth', () => {
  it('lấy token còn sống ≥ 30 s', async () => {
    const deps = { getAccessToken: vi.fn(async () => 'tok-a'), refresh: vi.fn(async () => 'tok-r') };
    await expect(buildHandshakeAuth(CHARACTER, '0.1.0', deps, false)).resolves.toEqual({
      token: 'tok-a',
      characterId: CHARACTER,
      protocolVersion: PROTOCOL_VERSION,
      clientVersion: '0.1.0',
    });
    expect(deps.getAccessToken).toHaveBeenCalledWith({ minValidityMs: SOCKET_TOKEN_MIN_VALIDITY_MS });
    expect(SOCKET_TOKEN_MIN_VALIDITY_MS).toBe(30_000);
    expect(deps.refresh).not.toHaveBeenCalled();
  });

  it('forceRefresh → gọi refresh, không dùng token trong RAM', async () => {
    const deps = { getAccessToken: vi.fn(async () => 'tok-a'), refresh: vi.fn(async () => 'tok-r') };
    await expect(buildHandshakeAuth(CHARACTER, '0.1.0', deps, true)).resolves.toMatchObject({ token: 'tok-r' });
    expect(deps.getAccessToken).not.toHaveBeenCalled();
  });

  it('refresh lỗi → từ chối với đúng lỗi đó', async () => {
    const failure = new Error('REFRESH_INVALID');
    const deps = { getAccessToken: vi.fn(async () => Promise.reject(failure)), refresh: vi.fn(async () => 'x') };
    await expect(buildHandshakeAuth(CHARACTER, '0.1.0', deps, false)).rejects.toBe(failure);
  });
});
