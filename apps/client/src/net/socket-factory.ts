// Tạo socket Socket.IO của namespace game (PROTOCOL.md mục 1.4, ARCHITECTURE.md mục 13.2, A-216). Chỉ nạp trong
// chunk của màn Game (app/game-session.ts dùng import động), nên socket.io-client không nằm trong bundle đăng nhập.
// `reconnection: false`: mọi lần nối lại do `GameSocket` tự hẹn (một bộ hẹn giờ, lịch D-55 ở reconnect-backoff.ts).
// Hạn mở kết nối của Manager (engine.io) đặt lại ở MỖI lần thử (`connect(openTimeoutMs)`): socket.io-client 4.8 đọc
// `Manager._timeout` ở mỗi lần `open()` và xoá hẹn ngay khi engine mở. Watchdog 12 s của GameSocket chỉ chạy sau khi
// gửi gói CONNECT, nên engine không mở được thì chính hạn này báo `connect_error` không mã (backoff, không tính
// `INTERNAL`).
import { SOCKET_NAMESPACE, SOCKET_PATH, type ClientToServerEvents } from '@dw/shared';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
import type { AckEvent, AuthProvider, GameIoSocket } from './game-socket-types';

export function createGameIo(auth: AuthProvider): GameIoSocket {
  // Socket không định kiểu event: GameSocket tự kiểm payload (DEV) và tự phân phối theo tên event.
  const socket: Socket = io(SOCKET_NAMESPACE, {
    path: SOCKET_PATH,
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    autoConnect: false,
    forceNew: true,
    reconnection: false,
    timeout: SOCKET_CONNECT_TIMEOUT_MS,
    auth: (cb) => auth(cb),
  });
  return {
    get connected() {
      return socket.connected;
    },
    get sendBuffer() {
      return socket.sendBuffer;
    },
    connect: (openTimeoutMs) => {
      socket.io.timeout(openTimeoutMs); // hạn mở engine của riêng lần thử này (D-55)
      socket.connect();
    },
    disconnect: () => {
      socket.disconnect();
    },
    on: (event, fn) => {
      // Socket.IO gọi listener với đúng các đối số của gói tin; kiểu cụ thể do GameSocket kiểm (DEV) và tự đọc.
      socket.on(event, fn as (...args: unknown[]) => void);
    },
    off: (event) => {
      if (event === undefined) socket.off();
      else socket.off(event);
    },
    emit: <K extends keyof ClientToServerEvents>(event: K, ...args: Parameters<ClientToServerEvents[K]>) => {
      socket.emit(event, ...args);
    },
    // Ack dạng callback (không `emitWithAck`): callback chạy ngay khi gói ack được dispatch, đúng thứ tự với các event
    // tới sau trong cùng payload polling (PROTOCOL.md mục 5.8).
    emitWithAckTimeout: <E extends AckEvent>(
      event: E,
      payload: Parameters<ClientToServerEvents[E]>[0],
      timeoutMs: number,
      cb: (err: Error | null, res: unknown) => void,
    ) => {
      socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, res: unknown) => cb(err, res));
    },
  };
}
