// Dòng dữ liệu thế giới từ server tới prediction và kho thực thể khác (C5.4, A-234): bỏ snapshot cũ
// (tick ≤ tick đã nhận); trước khi map dựng xong thì giữ lại snapshot mới nhất và danh sách event entity theo thứ tự,
// áp dụng ngay sau khi dựng (trước khi gửi `map:ready`). Sau mỗi lần áp dụng snapshot báo `onSnapshotApplied` (đo độ trễ
// nội suy của D-01 lúc áp dụng, A-303; `buffered` = áp dụng từ bộ giữ trước khi dựng map).
import type { EntityDespawnPayload, EntitySpawnPayload, EntityUpdatePayload, WorldSnapshot } from '@dw/shared';
import type { RemoteEntityStore } from '../entities/remote-entity-store';

type EntityEvent =
  | { readonly kind: 'spawn'; readonly p: EntitySpawnPayload }
  | { readonly kind: 'despawn'; readonly p: EntityDespawnPayload }
  | { readonly kind: 'update'; readonly p: EntityUpdatePayload };

/** Trần số event entity giữ lại trong lúc chờ dựng map (server tự kích hoạt sau tối đa 15 s). */
const MAX_BUFFERED_ENTITY_EVENTS = 512;

export interface WorldFeedTargets {
  readonly prediction: { reconcile(s: WorldSnapshot): void };
  readonly remote: Pick<RemoteEntityStore, 'clear' | 'spawn' | 'despawn' | 'update' | 'applySnapshot'>;
  readonly transition: { onSnapshot(): void };
  /** `entity:update` của chính mình (nameplate); trả true nếu đã xử lý. */
  readonly selfUpdate: (p: EntityUpdatePayload) => boolean;
  /** Gọi sau `remote.applySnapshot`. */
  readonly onSnapshotApplied?: (tick: number, buffered: boolean) => void;
}

export class WorldFeed {
  private built = false;
  private lastTick = 0;
  private pendingSnapshot: WorldSnapshot | null = null;
  private pendingEntities: EntityEvent[] = [];

  constructor(private readonly t: WorldFeedTargets) {}

  get mapBuilt(): boolean {
    return this.built;
  }

  get latestSnapshotTick(): number {
    return this.lastTick;
  }

  /** `session:welcome`: kết nối mới, tick đếm lại; bỏ thực thể và mọi thứ đang giữ. */
  onWelcome(): void {
    this.lastTick = 0;
    this.dropBuffers();
    this.t.remote.clear();
  }

  /** `map:enter`: chưa có map để áp dụng; bỏ thực thể và mọi thứ đang giữ của map trước. */
  onMapEnter(): void {
    this.built = false;
    this.dropBuffers();
    this.t.remote.clear();
  }

  /** Map đã dựng (gọi trong `onMapBuilt`, sau `prediction.enterMap`): áp dụng event và snapshot đang giữ. */
  onMapBuilt(): void {
    this.built = true;
    const events = this.pendingEntities;
    const snapshot = this.pendingSnapshot;
    this.dropBuffers();
    for (const e of events) this.applyEntity(e);
    if (snapshot !== null) this.applySnapshot(snapshot, true);
  }

  snapshot(s: WorldSnapshot): void {
    const tick = s[0];
    if (tick <= this.lastTick) return;
    this.lastTick = tick;
    if (this.built) this.applySnapshot(s, false);
    else this.pendingSnapshot = s;
  }

  spawn(p: EntitySpawnPayload): void {
    this.entity({ kind: 'spawn', p });
  }

  despawn(p: EntityDespawnPayload): void {
    this.entity({ kind: 'despawn', p });
  }

  update(p: EntityUpdatePayload): void {
    if (this.t.selfUpdate(p)) return;
    this.entity({ kind: 'update', p });
  }

  private entity(e: EntityEvent): void {
    if (this.built) this.applyEntity(e);
    else if (this.pendingEntities.length < MAX_BUFFERED_ENTITY_EVENTS) this.pendingEntities.push(e);
  }

  private applyEntity(e: EntityEvent): void {
    if (e.kind === 'spawn') this.t.remote.spawn(e.p);
    else if (e.kind === 'despawn') this.t.remote.despawn(e.p.eids);
    else this.t.remote.update(e.p);
  }

  private applySnapshot(s: WorldSnapshot, buffered: boolean): void {
    this.t.prediction.reconcile(s);
    this.t.remote.applySnapshot(s[0], s[3]);
    this.t.onSnapshotApplied?.(s[0], buffered);
    this.t.transition.onSnapshot();
  }

  private dropBuffers(): void {
    this.pendingSnapshot = null;
    this.pendingEntities = [];
  }
}
