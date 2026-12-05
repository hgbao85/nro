// Xử lý entity khi socket ngắt (PROTOCOL.md mục 2.8). M3 (staging SD-1): mọi lý do đều lưu và gỡ ngay ('leave');
// P1-34 (M4) trả 'linkdead' cho `transport close`, `transport error`, `ping timeout`, `parse error` (D-10, D-26).
import type { DisconnectReason } from 'socket.io';

export type DisconnectAction = 'leave' | 'linkdead';

export function disconnectAction(_reason: DisconnectReason): DisconnectAction {
  return 'leave';
}
