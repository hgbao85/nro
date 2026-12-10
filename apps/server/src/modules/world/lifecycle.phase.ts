// Bước 1 của tick (ARCHITECTURE.md mục 8.2):
// - Entity có socket đang LOADING (hoặc LINKDEAD vừa gắn socket mới) mà quá MAP_READY_TIMEOUT_MS kể từ `map:enter`
//   vẫn chưa gửi `map:ready` → server tự kích hoạt, `readyReceived` vẫn false (D-36): entity hiện với người khác, đứng
//   yên (bước trung tính), input vẫn bị bỏ tới khi có `map:ready`.
// - Entity không socket (LINKDEAD, hoặc LOADING mất socket giữa chừng, A-286) đã tới `linkdeadUntil` (D-26) → báo các
//   listener `onGraceExpired` (WorldService lưu + gỡ). Việc gỡ được hoãn tới ngay sau tick (A-199, A-288) vì cấu trúc
//   khu không đổi trong tick. Tài khoản đang giữ khoá handshake (`AccountLocks.isHeld`) được bỏ qua ở tick này: chính
//   handshake đó sẽ gắn lại entity (resume) hoặc gỡ nó (takeover).
import { MAP_READY_TIMEOUT_MS } from '@dw/shared';
import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { AccountLocks } from './account-locks';
import { activate } from './activation';
import { MapInstanceManager } from './map-instance-manager';
import type { PlayerEntity } from './player-entity';
import { ThrottledCounter } from './throttled-counter';
import type { TickContext, TickPhase } from './tick-context';

export type GraceExpiredListener = (e: PlayerEntity) => void;

/** Đang chờ `map:ready` của socket hiện tại. */
export function awaitsMapReady(e: PlayerEntity): boolean {
  if (e.link === null || e.readyReceived) return false;
  return e.lifecycle === 'LOADING' || e.lifecycle === 'LINKDEAD';
}

/** Entity không socket đã hết grace (ARCHITECTURE.md mục 8.2 bước 1): LINKDEAD hoặc LOADING không socket. */
export function isGraceExpired(e: PlayerEntity, nowMs: number): boolean {
  return e.link === null && e.linkdeadUntil !== null && nowMs >= e.linkdeadUntil;
}

@Injectable()
export class LifecyclePhase implements TickPhase {
  private readonly logger = new Logger('LifecyclePhase');
  private readonly expiredListeners: GraceExpiredListener[] = [];
  /** ≤ 1 dòng `world.grace_listener_failed` mỗi giây, kèm số lần dồn. */
  private readonly failureLog = new ThrottledCounter();

  constructor(
    private readonly instances: MapInstanceManager,
    private readonly locks: AccountLocks,
  ) {}

  onGraceExpired(fn: GraceExpiredListener): void {
    this.expiredListeners.push(fn);
  }

  run(ctx: TickContext): void {
    for (const inst of this.instances.ordered()) {
      for (const e of inst.entitiesByEid()) {
        if (awaitsMapReady(e)) {
          if (ctx.nowMs - e.mapEnterSentAt >= MAP_READY_TIMEOUT_MS) activate(e, false);
        } else if (isGraceExpired(e, ctx.nowMs) && !this.locks.isHeld(e.accountId)) {
          ctx.defer(() => this.notifyExpired(e, ctx.nowMs));
        }
      }
    }
  }

  private notifyExpired(e: PlayerEntity, nowMs: number): void {
    for (const fn of this.expiredListeners) {
      try {
        fn(e);
      } catch (err) {
        const count = this.failureLog.hit(nowMs);
        if (count !== null) {
          this.logger.error({
            msg: 'world.grace_listener_failed',
            characterId: e.characterId,
            count,
            error: describeError(err),
          });
        }
      }
    }
  }
}
