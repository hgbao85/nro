// Bước 1 của tick (ARCHITECTURE.md mục 8.2): entity có socket đang LOADING (hoặc LINKDEAD vừa gắn socket mới) mà quá
// MAP_READY_TIMEOUT_MS kể từ `map:enter` vẫn chưa gửi `map:ready` → server tự kích hoạt, `readyReceived` vẫn false
// (D-36): entity hiện với người khác, đứng yên (bước trung tính), input vẫn bị bỏ tới khi có `map:ready`.
// Chỗ của P1-34: gỡ entity LINKDEAD không socket đã quá `linkdeadUntil`, trừ khi `AccountLocks.isHeld(accountId)`
// (handshake đang gắn lại); ở M3 `linkdeadUntil` luôn null (SD-1) nên chưa có nhánh này.
import { MAP_READY_TIMEOUT_MS } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { activate } from './activation';
import { MapInstanceManager } from './map-instance-manager';
import type { PlayerEntity } from './player-entity';
import type { TickContext, TickPhase } from './tick-context';

/** Đang chờ `map:ready` của socket hiện tại. */
export function awaitsMapReady(e: PlayerEntity): boolean {
  if (e.link === null || e.readyReceived) return false;
  return e.lifecycle === 'LOADING' || e.lifecycle === 'LINKDEAD';
}

@Injectable()
export class LifecyclePhase implements TickPhase {
  constructor(private readonly instances: MapInstanceManager) {}

  run(ctx: TickContext): void {
    for (const inst of this.instances.ordered()) {
      for (const e of inst.entitiesByEid()) {
        if (awaitsMapReady(e) && ctx.nowMs - e.mapEnterSentAt >= MAP_READY_TIMEOUT_MS) activate(e, false);
      }
    }
  }
}
