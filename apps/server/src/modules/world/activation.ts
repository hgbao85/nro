// Kích hoạt entity (PROTOCOL.md mục 5.4, D-36): LOADING/LINKDEAD → ACTIVE, vào room, vào lưới AOI, đặt lại `view`
// để outbound kế tiếp gửi `entity:spawn` toàn bộ AOI rồi `player:stats` (+ thông báo lần đầu). Gọi từ handler
// `map:ready` (`readyReceived = true`) hoặc từ LifecyclePhase khi quá MAP_READY_TIMEOUT_MS (`readyReceived = false`).
import { EntityFlags } from '@dw/shared';
import { resetClientView } from './client-view';
import type { PlayerEntity } from './player-entity';

export function activate(e: PlayerEntity, readyReceived: boolean): void {
  e.lifecycle = 'ACTIVE';
  e.linkdeadUntil = null;
  e.flags &= ~EntityFlags.LINKDEAD;
  void e.link?.socket.join(e.instance.room);
  e.instance.grid.upsert(e.eid, e.phys.x, e.phys.y);
  resetClientView(e.view);
  e.activationPending = true;
  e.readyReceived = readyReceived;
}
