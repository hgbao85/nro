// Dữ liệu thực thể khác trong AOI (không Phaser): thông tin spawn + vòng 20 mẫu server gần nhất mỗi eid (PROTOCOL.md
// mục 5.9–5.12, 7.5). Nguồn mẫu cho nội suy (P1-43, `systems/interpolation-system.ts`); listener báo spawn/despawn/
// update/clear cho roster và hệ nội suy. Mẫu được tái sử dụng (không cấp phát mỗi snapshot, ARCHITECTURE.md mục 18).
import type {
  Appearance,
  EntityDespawnPayload,
  EntitySpawnPayload,
  EntityTuple,
  EntityUpdatePayload,
  Race,
} from '@dw/shared';

export const REMOTE_SAMPLE_CAPACITY = 20;
const SAMPLE_POOL_MAX = 1_024;

export interface RemoteSample {
  tick: number;
  x: number;
  y: number;
  anim: number;
  flags: number;
}

export interface RemoteEntity {
  readonly eid: number;
  name: string;
  race: Race;
  level: number;
  appearance: Appearance;
  /** Cũ → mới, tối đa REMOTE_SAMPLE_CAPACITY. */
  readonly samples: RemoteSample[];
}

export interface RemoteEntityListener {
  /** Thay thế cùng eid: `onDespawned(eid)` trước rồi `onSpawned`. */
  onSpawned(e: Readonly<RemoteEntity>): void;
  onDespawned(eid: number): void;
  /** Cấp hoặc tên đổi (`entity:update`). */
  onUpdated(e: Readonly<RemoteEntity>): void;
  onCleared(): void;
}

export class RemoteEntityStore {
  private readonly entities = new Map<number, RemoteEntity>();
  private readonly pool: RemoteSample[] = [];
  private latestTick = 0;

  constructor(private readonly listener: RemoteEntityListener | null = null) {}

  get size(): number {
    return this.entities.size;
  }

  /** Tick của snapshot mới nhất đã áp dụng; 0 sau `clear()`. */
  get latestSnapshotTick(): number {
    return this.latestTick;
  }

  /** `session:welcome`, `map:enter`: bỏ hết. */
  clear(): void {
    for (const e of this.entities.values()) this.recycle(e);
    this.entities.clear();
    this.latestTick = 0;
    this.listener?.onCleared();
  }

  /** Thêm hoặc thay (cùng eid) và đặt mẫu đầu tiên ở `p.tick`. */
  spawn(p: EntitySpawnPayload): void {
    for (const s of p.entities) {
      const existing = this.entities.get(s.eid);
      if (existing !== undefined) {
        this.recycle(existing);
        this.entities.delete(s.eid);
        this.listener?.onDespawned(s.eid);
      }
      const entity: RemoteEntity = {
        eid: s.eid,
        name: s.name,
        race: s.race,
        level: s.level,
        appearance: { ...s.appearance },
        samples: existing?.samples ?? [],
      };
      this.pushSample(entity, p.tick, s.x, s.y, s.anim, s.flags);
      this.entities.set(s.eid, entity);
      this.listener?.onSpawned(entity);
    }
  }

  /** Gỡ ngay cả mẫu (PROTOCOL.md mục 5.10); eid lạ bỏ qua. */
  despawn(eids: EntityDespawnPayload['eids']): void {
    for (const eid of eids) {
      const e = this.entities.get(eid);
      if (e === undefined) continue;
      this.recycle(e);
      this.entities.delete(eid);
      this.listener?.onDespawned(eid);
    }
  }

  update(p: EntityUpdatePayload): void {
    const e = this.entities.get(p.eid);
    if (e === undefined || (p.level === undefined && p.name === undefined)) return;
    if (p.level !== undefined) e.level = p.level;
    if (p.name !== undefined) e.name = p.name;
    this.listener?.onUpdated(e);
  }

  /**
   * Thêm mẫu cho eid có trong snapshot; eid vắng mặt giữ nguyên; eid lạ (chưa spawn) bị bỏ qua. Mẫu ngầm (A-305):
   * entity có lại sau một quãng vắng (mẫu cuối cũ hơn snapshot liền trước) được chèn một bản sao mẫu cuối tại tick
   * của snapshot liền trước, để chuyển động bắt đầu đúng tick thay vì kéo dài từ mẫu cũ.
   */
  applySnapshot(tick: number, tuples: readonly EntityTuple[]): void {
    const prev = this.latestTick;
    const newer = tick > prev;
    if (newer) this.latestTick = tick;
    for (const [eid, x, y, anim, flags] of tuples) {
      const e = this.entities.get(eid);
      if (e === undefined) continue;
      const last = e.samples[e.samples.length - 1];
      if (last !== undefined && tick < last.tick) continue;
      if (last !== undefined && tick === last.tick) {
        last.x = x;
        last.y = y;
        last.anim = anim;
        last.flags = flags;
        continue;
      }
      if (newer && prev > 0 && last !== undefined && last.tick < prev) {
        this.pushSample(e, prev, last.x, last.y, last.anim, last.flags);
      }
      this.pushSample(e, tick, x, y, anim, flags);
    }
  }

  latest(eid: number): RemoteSample | undefined {
    const e = this.entities.get(eid);
    return e === undefined ? undefined : e.samples[e.samples.length - 1];
  }

  get(eid: number): RemoteEntity | undefined {
    return this.entities.get(eid);
  }

  forEach(fn: (e: RemoteEntity) => void): void {
    this.entities.forEach(fn);
  }

  private pushSample(e: RemoteEntity, tick: number, x: number, y: number, anim: number, flags: number): void {
    const s = e.samples.length >= REMOTE_SAMPLE_CAPACITY ? e.samples.shift() : this.pool.pop();
    const sample = s ?? { tick, x, y, anim, flags };
    sample.tick = tick;
    sample.x = x;
    sample.y = y;
    sample.anim = anim;
    sample.flags = flags;
    e.samples.push(sample);
  }

  private recycle(e: RemoteEntity): void {
    while (e.samples.length > 0) {
      const s = e.samples.pop();
      if (s !== undefined && this.pool.length < SAMPLE_POOL_MAX) this.pool.push(s);
    }
  }
}
