// D-55 — hạn mở engine theo từng lần thử: `createGameIo(auth).connect(ms)` đặt `timeout` của Manager (socket.io-client
// 4.8: `Manager.open()` đọc `_timeout` ở mỗi lần mở engine) NGAY TRƯỚC `socket.connect()`; tuỳ chọn ban đầu của `io()`
// là hạn mặc định 10 s, không tự kết nối, không tự nối lại. socket.io-client được thay bằng bản giả (vi.mock).
import { RECONNECT_OPEN_TIMEOUT_MS, SOCKET_NAMESPACE, SOCKET_PATH } from '@dw/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
import { createGameIo } from './socket-factory';

const { calls, created } = vi.hoisted(() => ({
  /** Thứ tự gọi trên socket giả: `timeout <ms>` (Manager) và `connect`. */
  calls: [] as string[],
  /** Đối số của mỗi lần gọi `io(uri, opts)`. */
  created: [] as { uri: string; opts: Record<string, unknown> }[],
}));

vi.mock('socket.io-client', () => ({
  io: (uri: string, opts: Record<string, unknown>) => {
    created.push({ uri, opts });
    return {
      io: {
        timeout: (ms: number) => {
          calls.push(`timeout ${ms}`);
        },
      },
      connected: false,
      sendBuffer: [],
      connect: () => {
        calls.push('connect');
      },
      disconnect: () => undefined,
      on: () => undefined,
      off: () => undefined,
      emit: () => undefined,
    };
  },
}));

beforeEach(() => {
  calls.length = 0;
  created.length = 0;
});

describe('createGameIo', () => {
  it('io(): namespace game, hạn mở mặc định 10 s, không tự kết nối, không tự nối lại, Manager riêng', () => {
    createGameIo(() => undefined);
    expect(created).toHaveLength(1);
    expect(created[0]?.uri).toBe(SOCKET_NAMESPACE);
    expect(created[0]?.opts).toMatchObject({
      path: SOCKET_PATH,
      autoConnect: false,
      forceNew: true,
      reconnection: false,
      timeout: SOCKET_CONNECT_TIMEOUT_MS,
    });
    expect(calls).toEqual([]);
  });

  it('connect(ms): đặt timeout của Manager ngay trước socket.connect(), mỗi lần thử một hạn riêng', () => {
    const io = createGameIo(() => undefined);
    io.connect(RECONNECT_OPEN_TIMEOUT_MS);
    io.connect(SOCKET_CONNECT_TIMEOUT_MS);
    expect(calls).toEqual([
      `timeout ${RECONNECT_OPEN_TIMEOUT_MS}`,
      'connect',
      `timeout ${SOCKET_CONNECT_TIMEOUT_MS}`,
      'connect',
    ]);
  });
});
