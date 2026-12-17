// Liên kết entity ↔ kết nối hiện tại. Session cài đặt bằng `SocketSession`; world chỉ thấy giao diện này nên không
// import session. World chỉ gọi `reportViolation`/`kick` từ callback đã hoãn (`ctx.defer`), không bao giờ trong tick.
import type { C2SEventName, KickReason, ViolationCode } from '@dw/shared';
import type { GameSocket } from './game-socket.types';

export interface PlayerLink {
  readonly socket: GameSocket;
  /**
   * `atMs`: mốc ms đơn điệu (GAME_CLOCK) lúc vi phạm xảy ra. World truyền `ctx.nowMs` của tick phát hiện: callback hoãn
   * chạy cuối tick, trễ một khoảng thay đổi theo tick, nên dùng giờ lúc chạy thì bộ gộp 1 lần/1000 ms (PROTOCOL.md mục
   * 3.5) có lúc thấy hai lần cách nhau dưới 1000 ms và bỏ sót một lần. Không truyền: giờ lúc gọi.
   */
  reportViolation(code: ViolationCode, event: C2SEventName, atMs?: number): void;
  kick(reason: KickReason): void;
}
