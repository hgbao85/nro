// PROTOCOL.md mục 1.4, 11.5, A-273, A-296: tuỳ chọn engine, kiểm Origin và cổng tắt server của socket `/game`.
import type { IncomingMessage } from 'node:http';
import { SOCKET_PATH } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { type AllowRequest, createOriginCheck, gameSocketOptions, gateAllowRequest } from './game-socket.options';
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

describe('gateAllowRequest (A-296)', () => {
  const req = { headers: {} } as IncomingMessage;

  it('đang tắt server → callback(SERVER_SHUTTING_DOWN, false), không gọi inner', () => {
    const inner = vi.fn<AllowRequest>();
    const cb = vi.fn();
    gateAllowRequest(inner, () => true)(req, cb);
    expect(cb).toHaveBeenCalledExactlyOnceWith('SERVER_SHUTTING_DOWN', false);
    expect(inner).not.toHaveBeenCalled();
  });

  it('còn mở → kết quả của inner', () => {
    const inner = vi.fn<AllowRequest>((_r, callback) => callback('ORIGIN_FORBIDDEN', false));
    const cb = vi.fn();
    gateAllowRequest(inner, () => false)(req, cb);
    expect(inner).toHaveBeenCalledExactlyOnceWith(req, cb);
    expect(cb).toHaveBeenCalledExactlyOnceWith('ORIGIN_FORBIDDEN', false);
  });

  it('gameSocketOptions dùng isClosing cho allowRequest (mặc định luôn mở)', () => {
    const config = { CORS_ORIGINS: ORIGINS } as unknown as AppConfig;
    let closing = false;
    const allow = gameSocketOptions(config, () => closing).allowRequest;
    const cb = vi.fn();
    allow?.(req, cb);
    closing = true;
    allow?.(req, cb);
    gameSocketOptions(config).allowRequest?.(req, cb);
    expect(cb.mock.calls).toEqual([
      [null, true],
      ['SERVER_SHUTTING_DOWN', false],
      [null, true],
    ]);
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
