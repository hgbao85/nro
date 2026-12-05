// Kết nối game đang mở của tab (nếu có), để đăng xuất đóng socket TRƯỚC khi gọi POST /api/auth/logout (D-26,
// PROTOCOL.md mục 8.4) mà net/logout.ts không phải import socket.io-client (chunk game chỉ nạp ở màn Game).
import type { CloseReason } from './game-socket-types';

export interface ClosableConnection {
  close(reason: CloseReason): void;
}

let active: ClosableConnection | null = null;

export function setActiveGameConnection(c: ClosableConnection | null): void {
  active = c;
}

/** Đóng kết nối đang mở (nếu có); gọi nhiều lần vô hại. */
export function closeActiveGameConnection(reason: CloseReason): void {
  active?.close(reason);
}
