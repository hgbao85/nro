// Danh tính hiển thị của entity khác (C3.5, A-306): texture nhân vật đã phối màu và nhãn nameplate. Mỗi frame
// `pump()` gắn texture cho entity đang chờ: key đã có trong cache lấy ngay, key mới chỉ được SINH tối đa
// CHARACTER_TEXTURE_BUILDS_PER_FRAME lần (tránh giật khi nhiều người vào AOI cùng lúc). Mỗi key đã acquire được
// release đúng một lần (despawn, thay thế, clear, dispose); cache giữ texture thêm 30 s (A-172).
import type { Appearance, Race } from '@dw/shared';
import { characterTextureKey, type CharacterTextureKey } from '../assets/texture-keys';
import type { RemoteEntity, RemoteEntityListener } from '../entities/remote-entity-store';
import { CHARACTER_TEXTURE_BUILDS_PER_FRAME } from '../game-constants';
import type { GameText } from '../game-types';
import type { CharacterTextures } from './self-controller';

export interface RosterTextures extends CharacterTextures {
  has(key: CharacterTextureKey): boolean;
}

export interface RosterEntry {
  readonly eid: number;
  readonly race: Race;
  readonly appearance: Appearance;
  /** GameText.nameplate(name, level). */
  displayLabel: string;
  /** null khi texture còn chờ sinh. */
  textureKey: CharacterTextureKey | null;
}

/** Key texture cần dùng, tính một lần lúc spawn (pump không dựng chuỗi mỗi frame). */
type Entry = RosterEntry & { readonly wanted: CharacterTextureKey };

export interface RemoteRosterDeps {
  readonly textures: RosterTextures;
  readonly text: GameText;
  readonly buildsPerFrame?: number;
}

export class RemoteRoster implements RemoteEntityListener {
  private readonly entries = new Map<number, Entry>();
  /** eid chờ texture, theo thứ tự spawn. */
  private readonly pending: number[] = [];
  private readonly budget: number;

  constructor(private readonly deps: RemoteRosterDeps) {
    this.budget = Math.max(0, Math.floor(deps.buildsPerFrame ?? CHARACTER_TEXTURE_BUILDS_PER_FRAME));
  }

  get size(): number {
    return this.entries.size;
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  get(eid: number): Readonly<RosterEntry> | undefined {
    return this.entries.get(eid);
  }

  onSpawned(e: Readonly<RemoteEntity>): void {
    this.drop(e.eid);
    this.entries.set(e.eid, {
      eid: e.eid,
      race: e.race,
      appearance: e.appearance,
      displayLabel: this.deps.text.nameplate(e.name, e.level),
      textureKey: null,
      wanted: characterTextureKey(e.race, e.appearance),
    });
    this.pending.push(e.eid);
  }

  onDespawned(eid: number): void {
    this.drop(eid);
  }

  onUpdated(e: Readonly<RemoteEntity>): void {
    const entry = this.entries.get(e.eid);
    if (entry === undefined) return;
    const label = this.deps.text.nameplate(e.name, e.level);
    if (label !== entry.displayLabel) entry.displayLabel = label;
  }

  onCleared(): void {
    this.releaseAll();
  }

  /** Mỗi frame: gắn texture cho entity đang chờ, theo ngân sách sinh texture mới của frame. */
  pump(): void {
    let builds = this.budget;
    let kept = 0;
    const { textures } = this.deps;
    for (let i = 0; i < this.pending.length; i++) {
      const eid = this.pending[i];
      const entry = eid === undefined ? undefined : this.entries.get(eid);
      if (eid === undefined || entry === undefined || entry.textureKey !== null) continue;
      const cached = textures.has(entry.wanted);
      if (cached || builds > 0) {
        if (!cached) builds -= 1;
        entry.textureKey = textures.acquire(entry.race, entry.appearance);
        continue;
      }
      this.pending[kept++] = eid;
    }
    this.pending.length = kept;
  }

  dispose(): void {
    this.releaseAll();
  }

  private drop(eid: number): void {
    const entry = this.entries.get(eid);
    if (entry === undefined) return;
    this.entries.delete(eid);
    if (entry.textureKey !== null) this.deps.textures.release(entry.textureKey);
    else {
      const at = this.pending.indexOf(eid);
      if (at >= 0) this.pending.splice(at, 1);
    }
  }

  private releaseAll(): void {
    for (const entry of this.entries.values()) {
      if (entry.textureKey !== null) this.deps.textures.release(entry.textureKey);
    }
    this.entries.clear();
    this.pending.length = 0;
  }
}
