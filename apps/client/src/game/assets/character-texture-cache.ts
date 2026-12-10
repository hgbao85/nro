// Texture nhân vật đã phối màu, sinh lười theo entity/preview (D-40, ASSETS.md mục 4.4): sinh lần đầu có người dùng,
// giữ khi còn entity dùng, giải phóng sau 30 giây không còn ai dùng (tránh tạo lại khi entity ra vào biên AOI).
import type { Appearance, Race } from '@dw/shared';
import { sharedCharacterFactory, type CharacterSheetFactory } from './procedural';
import { characterTextureKey, type CharacterTextureKey } from './texture-keys';
import type { TextureSink } from './texture-sink';

export const CHARACTER_TEXTURE_RELEASE_MS = 30_000;

/** Hẹn giờ có thể huỷ (mặc định setTimeout; test thay bằng đồng hồ giả). */
export type ScheduleRelease = (fn: () => void, ms: number) => () => void;

const defaultSchedule: ScheduleRelease = (fn, ms) => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
};

interface Entry {
  refs: number;
  cancel: (() => void) | undefined;
}

export class CharacterTextureCache {
  private readonly entries = new Map<CharacterTextureKey, Entry>();
  private disposed = false;

  constructor(
    private readonly sink: TextureSink,
    private readonly factory: CharacterSheetFactory = sharedCharacterFactory,
    private readonly schedule: ScheduleRelease = defaultSchedule,
    private readonly releaseMs: number = CHARACTER_TEXTURE_RELEASE_MS,
  ) {}

  /** Lấy (sinh nếu chưa có) texture cho một entity/preview và tăng bộ đếm; trả texture key. */
  acquire(race: Race, appearance: Appearance): CharacterTextureKey {
    const key = characterTextureKey(race, appearance);
    let entry = this.entries.get(key);
    if (entry === undefined) {
      if (!this.sink.has(key)) this.sink.add(key, this.factory.texture(race, appearance));
      entry = { refs: 0, cancel: undefined };
      this.entries.set(key, entry);
    }
    entry.cancel?.();
    entry.cancel = undefined;
    entry.refs += 1;
    return key;
  }

  /** Entity rời AOI/preview đóng: giảm bộ đếm; về 0 thì hẹn giải phóng sau `releaseMs`. */
  release(key: CharacterTextureKey): void {
    const entry = this.entries.get(key);
    if (entry === undefined || entry.refs === 0) return;
    entry.refs -= 1;
    if (entry.refs === 0 && !this.disposed) entry.cancel = this.schedule(() => this.evict(key), this.releaseMs);
  }

  /** Huỷ game: huỷ mọi hẹn giờ giải phóng 30 s còn chờ (texture đi cùng TextureManager bị huỷ). */
  dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      entry.cancel?.();
      entry.cancel = undefined;
    }
  }

  /** Texture đã có (đang giữ trong cache hoặc đã nằm trong sink): acquire sẽ không phải sinh mới. */
  has(key: CharacterTextureKey): boolean {
    return this.entries.has(key) || this.sink.has(key);
  }

  refCount(key: CharacterTextureKey): number {
    return this.entries.get(key)?.refs ?? 0;
  }

  /** Số texture nhân vật đang giữ trong sink. */
  get size(): number {
    return this.entries.size;
  }

  private evict(key: CharacterTextureKey): void {
    const entry = this.entries.get(key);
    if (entry === undefined || entry.refs > 0) return;
    this.entries.delete(key);
    this.sink.remove(key);
  }
}
