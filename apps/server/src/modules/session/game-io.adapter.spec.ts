// PROTOCOL.md mục 1.4: adapter dựng `Server` từ bản socket.io của @dw/server, dùng chung HTTP server (cổng 0);
// namespace mặc định `/` bị từ chối, `connectTimeout` ngắn (A-273); cổng tắt server → engine.io 403 (A-296).
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type ConnectErrorData, SOCKET_PATH } from '@dw/shared';
import type { INestApplicationContext } from '@nestjs/common';
import { Server } from 'socket.io';
import { io as connectClient } from 'socket.io-client';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { GameIoAdapter } from './game-io.adapter';
import { SOCKET_CONNECT_TIMEOUT_MS } from './session.constants';
import { ShutdownGate } from './shutdown-gate';

const config = {
  SOCKET_MAX_PAYLOAD_BYTES: 1024,
  SOCKET_PING_INTERVAL_MS: 5000,
  SOCKET_PING_TIMEOUT_MS: 5000,
  CORS_ORIGINS: ['http://localhost:5173'],
} as unknown as AppConfig;

describe('GameIoAdapter', () => {
  it('cổng 0 → Server của chính bản socket.io đã import, gắn tuỳ chọn mục 1.4', async () => {
    const http = createServer();
    const adapter = new GameIoAdapter(http as unknown as INestApplicationContext, config);
    const io = adapter.createIOServer(0, { path: '/khac' });
    try {
      expect(io).toBeInstanceOf(Server);
      expect(io.path()).toBe(SOCKET_PATH);
      expect(io.engine.opts.maxHttpBufferSize).toBe(1024);
      expect(io.connectTimeout()).toBe(SOCKET_CONNECT_TIMEOUT_MS);
    } finally {
      await new Promise<void>((resolve) => void io.close(() => resolve()));
    }
  });

  it('cổng khác 0 hoặc không có cổng → lỗi cấu hình', () => {
    const adapter = new GameIoAdapter(createServer() as unknown as INestApplicationContext, config);
    expect(() => adapter.createIOServer(3000)).toThrow(/cổng 0/);
    expect(() => adapter.createIOServer(undefined)).toThrow(/cổng 0/);
  });

  it('namespace `/` → connect_error PROTOCOL_MISMATCH, không socket nào được giữ; namespace khác vẫn vào được', async () => {
    const http = createServer();
    const adapter = new GameIoAdapter(http as unknown as INestApplicationContext, config);
    const io = adapter.createIOServer(0);
    io.of('/other');
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const opts = { path: SOCKET_PATH, transports: ['websocket'], reconnection: false, forceNew: true };
    const root = connectClient(`${base}/`, opts);
    const other = connectClient(`${base}/other`, opts);
    try {
      const data = await new Promise<unknown>((resolve, reject) => {
        root.on('connect', () => reject(new Error('namespace / không được nhận kết nối')));
        root.on('connect_error', (err: Error & { data?: unknown }) => resolve(err.data));
      });
      expect(data).toMatchObject({ code: 'PROTOCOL_MISMATCH' } satisfies Partial<ConnectErrorData>);
      expect(root.connected).toBe(false);
      expect(io.of('/').sockets.size).toBe(0);
      await new Promise<void>((resolve, reject) => {
        other.on('connect', () => resolve());
        other.on('connect_error', reject);
      });
    } finally {
      root.close();
      other.close();
      await new Promise<void>((resolve) => void io.close(() => resolve()));
    }
  });

  it('cổng tắt server đóng → handshake engine.io mới bị từ chối (connect_error không có data); tra gate lỗi → coi như mở', async () => {
    const gate = new ShutdownGate();
    const http = Object.assign(createServer(), { get: () => gate });
    const adapter = new GameIoAdapter(http as unknown as INestApplicationContext, config);
    const io = adapter.createIOServer(0);
    io.of('/other');
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const opts = { path: SOCKET_PATH, transports: ['websocket'], reconnection: false, forceNew: true };
    const outcome = (url: string): Promise<string> => {
      const c = connectClient(url, opts);
      return new Promise<string>((resolve) => {
        c.on('connect', () => resolve('connect'));
        c.on('connect_error', (err: Error & { data?: unknown }) => resolve(`error:${JSON.stringify(err.data)}`));
      }).finally(() => c.close());
    };
    try {
      await expect(outcome(`${base}/other`)).resolves.toBe('connect');
      gate.close(0);
      await expect(outcome(`${base}/other`)).resolves.toBe('error:undefined');
    } finally {
      await new Promise<void>((resolve) => void io.close(() => resolve()));
    }
  });
});
