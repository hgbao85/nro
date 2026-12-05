// Kiểm lại ở đoạn đồng bộ của bước 10 (PROTOCOL.md mục 2.2; A-196, A-272): phiên bị thu hồi, tài khoản bị khoá hay
// nhân vật bị xoá SAU khi handshake đã qua bước 4–7 (đã đọc Redis/DB) mà TRƯỚC lúc gắn socket thì không có gì để kick:
// SessionEventsListener chỉ thấy phiên đã nằm trong SessionRegistry và entity đã có trong world. PendingRevocations
// không đủ vì chỉ giữ sid tới khi Redis ghi xong key (thường ≈ 1 ms). Vì vậy mỗi domain event để lại một dấu trong RAM
// suốt HANDSHAKE_TOMBSTONE_MS (≥ hạn tổng handshake): mọi handshake đang chạy lúc event tới đều thấy dấu và bị từ chối
// đúng mã của bước tương ứng (4 → AUTH_INVALID, 5 → ACCOUNT_BANNED, 7 → CHARACTER_NOT_FOUND) trước mọi thay đổi.
import type { HandshakeErrorCode } from '@dw/shared';
import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DomainEventBus } from '../../common/events';
import { PendingRevocations } from '../auth';
import { GAME_CLOCK, type GameClock } from '../world';
import { HANDSHAKE_TOMBSTONE_MS } from './session.constants';

/** Tập khoá có hạn (ms của GAME_CLOCK); mục quá hạn bị bỏ khi đọc hoặc khi thêm mục mới. */
export class ExpiringKeys {
  private readonly untilByKey = new Map<string, number>();

  constructor(private readonly ttlMs: number) {}

  add(key: string, nowMs: number): void {
    for (const [k, until] of this.untilByKey) if (until <= nowMs) this.untilByKey.delete(k);
    this.untilByKey.set(key, nowMs + this.ttlMs);
  }

  has(key: string, nowMs: number): boolean {
    const until = this.untilByKey.get(key);
    if (until === undefined) return false;
    if (until > nowMs) return true;
    this.untilByKey.delete(key);
    return false;
  }

  get size(): number {
    return this.untilByKey.size;
  }
}

export interface HandshakeTarget {
  sid: string;
  accountId: string;
  characterId: string;
}

@Injectable()
export class HandshakeTombstones implements OnModuleInit, OnModuleDestroy {
  private readonly revokedSids = new ExpiringKeys(HANDSHAKE_TOMBSTONE_MS);
  private readonly bannedAccounts = new ExpiringKeys(HANDSHAKE_TOMBSTONE_MS);
  private readonly deletedCharacters = new ExpiringKeys(HANDSHAKE_TOMBSTONE_MS);
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly events: DomainEventBus,
    private readonly pending: PendingRevocations,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
  ) {}

  onModuleInit(): void {
    this.unsubscribers.push(
      this.events.subscribe('SessionRevoked', ({ sids }) => {
        const now = this.clock.now();
        for (const sid of sids) this.revokedSids.add(sid, now);
      }),
      this.events.subscribe('AccountBanned', ({ accountId }) => this.bannedAccounts.add(accountId, this.clock.now())),
      this.events.subscribe('CharacterDeleted', ({ characterId }) =>
        this.deletedCharacters.add(characterId, this.clock.now()),
      ),
    );
  }

  onModuleDestroy(): void {
    for (const off of this.unsubscribers.splice(0)) off();
  }

  /** Mã từ chối nếu sid/tài khoản/nhân vật vừa bị thu hồi/khoá/xoá (thứ tự như bước 4, 5, 7); null nếu còn hợp lệ. */
  rejection(target: HandshakeTarget): HandshakeErrorCode | null {
    const now = this.clock.now();
    if (this.pending.has(target.sid) || this.revokedSids.has(target.sid, now)) return 'AUTH_INVALID';
    if (this.bannedAccounts.has(target.accountId, now)) return 'ACCOUNT_BANNED';
    if (this.deletedCharacters.has(target.characterId, now)) return 'CHARACTER_NOT_FOUND';
    return null;
  }
}
