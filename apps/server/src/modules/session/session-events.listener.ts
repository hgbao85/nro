// Nhận domain event (D-30, D-44, A-152; ARCHITECTURE.md mục 5, AR-06) và kick socket tương ứng, đồng bộ trong request
// REST phát event (không bao giờ trong tick):
// - SessionRevoked { sids } → kick SESSION_REVOKED mọi socket của từng sid; entity LINKDEAD không socket mà socket cuối
//   thuộc sid đó → lưu + gỡ ngay (`revoked`, A-290), không chờ hết grace;
// - CharacterDeleted { characterId } → entity có socket: kick CHARACTER_DELETED; không socket: gỡ ngay;
// - AccountBanned { accountId } → phiên hiện hành kick ACCOUNT_BANNED; entity không socket của tài khoản: gỡ ngay.
// Presence của entity bị gỡ được xoá theo `world.onLeave` (A-289).
// Khoá đăng nhập tạm (D-44) không phát event nào nên không bao giờ ngắt socket đang mở.
import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DomainEventBus } from '../../common/events';
import { WorldService } from '../world';
import { SessionLifecycle } from './session-lifecycle.service';
import { SessionRegistry } from './session-registry';

@Injectable()
export class SessionEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly events: DomainEventBus,
    private readonly registry: SessionRegistry,
    private readonly lifecycle: SessionLifecycle,
    private readonly world: WorldService,
  ) {}

  onModuleInit(): void {
    this.unsubscribers.push(
      this.events.subscribe('SessionRevoked', ({ sids }) => {
        for (const sid of sids) {
          for (const s of this.registry.forSid(sid)) this.lifecycle.kick(s, 'SESSION_REVOKED');
          for (const characterId of this.registry.detachedCharactersOfSid(sid)) {
            const e = this.world.findByCharacter(characterId);
            if (e !== undefined && e.link === null) this.world.leave(e, 'revoked');
          }
        }
      }),
      this.events.subscribe('CharacterDeleted', ({ characterId }) => {
        const e = this.world.findByCharacter(characterId);
        if (e === undefined) return;
        if (e.link !== null) e.link.kick('CHARACTER_DELETED');
        else this.world.leave(e, 'deleted');
      }),
      this.events.subscribe('AccountBanned', ({ accountId }) => {
        const current = this.registry.currentForAccount(accountId);
        if (current !== undefined) this.lifecycle.kick(current, 'ACCOUNT_BANNED');
        for (const e of this.world.findByAccount(accountId)) if (e.link === null) this.world.leave(e, 'kicked');
      }),
    );
  }

  onModuleDestroy(): void {
    for (const off of this.unsubscribers.splice(0)) off();
  }
}
