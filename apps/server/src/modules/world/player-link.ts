// Liên kết entity ↔ kết nối hiện tại. Session cài đặt bằng `SocketSession`; world chỉ thấy giao diện này nên không
// import session. World chỉ gọi `reportViolation`/`kick` từ callback đã hoãn (`ctx.defer`), không bao giờ trong tick.
import type { C2SEventName, KickReason, ViolationCode } from '@dw/shared';
import type { GameSocket } from './game-socket.types';

export interface PlayerLink {
  readonly socket: GameSocket;
  reportViolation(code: ViolationCode, event: C2SEventName): void;
  kick(reason: KickReason): void;
}
