// PROTOCOL.md mục 1.4, 11.5, A-273: tuỳ chọn engine và kiểm Origin của socket `/game`.
import type { IncomingMessage } from 'node:http';
import { SOCKET_PATH } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { createOriginCheck, gameSocketOptions } from './game-socket.options';
import { HANDSHAKE_DEADLINE_MS, SOCKET_CONNECT_TIMEOUT_MS } from './session.constants';

const ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function check(origin: string | undefined): [string | null | undefined, boolean] {
  const cb = vi.fn();
  const req = { headers: origin === undefined ? {} : { origin } } as IncomingMessage;
  createOriginCheck(ORIGINS)(req, cb);
  expect(cb).toHaveBeenCalledTimes(1);
  return cb.mock.calls[0] as [string | null | undefined, boolean];
}

describe('createOriginCheck', () => {
  it('Origin có trong CORS_ORIGINS → cho qua', () => {
    expect(check('http://localhost:5173')).toEqual([null, true]);
  });
  it('Origin lạ → ORIGIN_FORBIDDEN (HTTP 403)', () => {
    expect(check('http://evil.example')).toEqual(['ORIGIN_FORBIDDEN', false]);
  });
  it('không có Origin (client không phải trình duyệt) → cho qua', () => {
    expect(check(undefined)).toEqual([null, true]);
  });
});

describe('gameSocketOptions', () => {
  it('đúng PROTOCOL.md mục 1.4, không bật connectionStateRecovery', () => {
    const config = {
      SOCKET_MAX_PAYLOAD_BYTES: 1024,
      SOCKET_PING_INTERVAL_MS: 5000,
      SOCKET_PING_TIMEOUT_MS: 5000,
      CORS_ORIGINS: ORIGINS,
    } as unknown as AppConfig;
    const o = gameSocketOptions(config);
    expect(o).toMatchObject({
      path: SOCKET_PATH,
      transports: ['websocket', 'polling'],
      maxHttpBufferSize: 1024,
      pingInterval: 5000,
      pingTimeout: 5000,
      connectTimeout: SOCKET_CONNECT_TIMEOUT_MS,
      perMessageDeflate: false,
      serveClient: false,
      cors: { origin: ORIGINS, credentials: false },
    });
    expect(typeof o.allowRequest).toBe('function');
    expect(o).not.toHaveProperty('connectionStateRecovery');
  });

  it('connectTimeout (A-273): ngắn hơn mặc định 45 s của Socket.IO, dài hơn hạn tổng handshake', () => {
    expect(SOCKET_CONNECT_TIMEOUT_MS).toBeLessThan(45_000);
    expect(SOCKET_CONNECT_TIMEOUT_MS).toBeGreaterThan(HANDSHAKE_DEADLINE_MS);
  });
});
