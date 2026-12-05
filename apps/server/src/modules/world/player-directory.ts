// Danh bạ mọi entity của tiến trình (mọi map, mọi khu): tra theo eid, characterId, accountId.
import { Injectable } from '@nestjs/common';
import type { PlayerEntity } from './player-entity';

const NONE: readonly PlayerEntity[] = Object.freeze([]);

@Injectable()
export class PlayerDirectory {
  private readonly byEidMap = new Map<number, PlayerEntity>();
  private readonly byCharacterMap = new Map<string, PlayerEntity>();
  private readonly byAccountMap = new Map<string, PlayerEntity[]>();

  get size(): number {
    return this.byEidMap.size;
  }

  add(e: PlayerEntity): void {
    this.byEidMap.set(e.eid, e);
    this.byCharacterMap.set(e.characterId, e);
    const list = this.byAccountMap.get(e.accountId);
    if (list === undefined) this.byAccountMap.set(e.accountId, [e]);
    else if (!list.includes(e)) list.push(e);
  }

  remove(e: PlayerEntity): void {
    if (this.byEidMap.get(e.eid) === e) this.byEidMap.delete(e.eid);
    if (this.byCharacterMap.get(e.characterId) === e) this.byCharacterMap.delete(e.characterId);
    const list = this.byAccountMap.get(e.accountId);
    if (list === undefined) return;
    const i = list.indexOf(e);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.byAccountMap.delete(e.accountId);
  }

  byEid(eid: number): PlayerEntity | undefined {
    return this.byEidMap.get(eid);
  }

  byCharacter(characterId: string): PlayerEntity | undefined {
    return this.byCharacterMap.get(characterId);
  }

  /** Bản sao (người gọi có thể gỡ entity trong lúc duyệt). */
  byAccount(accountId: string): readonly PlayerEntity[] {
    const list = this.byAccountMap.get(accountId);
    return list === undefined ? NONE : [...list];
  }

  all(): IterableIterator<PlayerEntity> {
    return this.byEidMap.values();
  }
}
