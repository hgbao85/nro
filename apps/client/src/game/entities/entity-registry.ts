// View của người chơi khác theo eid (C3.7, ARCHITECTURE.md mục 18, A-306): pool cấp sẵn ENTITY_VIEW_PREALLOC view
// lúc dựng scene, giữ tối đa ENTITY_VIEW_POOL_MAX view rảnh (thừa thì huỷ). Mỗi frame `sync` gắn view cho từng eid,
// chỉ bind khi key texture đổi, chỉ vẽ lại nameplate khi chữ đổi, đặt độ mờ và hiện/ẩn nameplate; eid không còn trong
// danh sách thì ẩn và trả về pool. Không cấp phát mỗi frame sau khi ấm máy.
import type { OtherFrame } from '../runtime/remote-presenter';
import { ENTITY_VIEW_POOL_MAX, ENTITY_VIEW_PREALLOC } from '../game-constants';
import type { EntityView } from './entity-view';

interface Slot<V extends EntityView> {
  readonly view: V;
  stamp: number;
  label: string;
  alpha: number;
  labelVisible: boolean | null;
}

export interface EntityRegistryOptions {
  readonly prealloc?: number;
  readonly poolMax?: number;
}

export class EntityRegistry<V extends EntityView> {
  private readonly active = new Map<number, Slot<V>>();
  private readonly pool: Slot<V>[] = [];
  private readonly poolMax: number;
  private stamp = 0;
  private readonly sweep = (slot: Slot<V>, eid: number): void => {
    if (slot.stamp !== this.stamp) this.release(eid, slot);
  };

  constructor(
    private readonly create: () => V,
    opts: EntityRegistryOptions = {},
  ) {
    this.poolMax = Math.max(0, opts.poolMax ?? ENTITY_VIEW_POOL_MAX);
    const prealloc = Math.min(this.poolMax, Math.max(0, opts.prealloc ?? ENTITY_VIEW_PREALLOC));
    for (let i = 0; i < prealloc; i++) this.pool.push(this.newSlot());
  }

  get activeCount(): number {
    return this.active.size;
  }

  get pooledCount(): number {
    return this.pool.length;
  }

  /** Bước 2 của WorldScene.update. */
  sync(others: readonly OtherFrame[], showLabels: boolean, zoom: number): void {
    this.stamp += 1;
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === undefined) continue;
      let slot = this.active.get(o.eid);
      if (slot === undefined) {
        slot = this.pool.pop() ?? this.newSlot();
        this.active.set(o.eid, slot);
        slot.alpha = Number.NaN;
        slot.labelVisible = null;
        slot.view.bind(o.textureKey, o.label); // view lấy từ pool: luôn bind lại (texture có thể đã được sinh lại)
        slot.label = o.label;
        slot.view.setVisible(true);
      } else if (slot.view.textureKey !== o.textureKey) {
        slot.view.bind(o.textureKey, o.label);
        slot.label = o.label;
      } else if (slot.label !== o.label) {
        slot.view.setLabel(o.label);
        slot.label = o.label;
      }
      if (slot.alpha !== o.alpha) {
        slot.view.setAlpha(o.alpha);
        slot.alpha = o.alpha;
      }
      slot.view.render(o.x, o.y, o.anim, o.facingLeft, zoom);
      if (slot.labelVisible !== showLabels) {
        slot.view.setLabelVisible(showLabels);
        slot.labelVisible = showLabels;
      }
      slot.stamp = this.stamp;
    }
    this.active.forEach(this.sweep);
  }

  destroy(): void {
    for (const slot of this.active.values()) slot.view.destroy();
    for (const slot of this.pool) slot.view.destroy();
    this.active.clear();
    this.pool.length = 0;
  }

  private newSlot(): Slot<V> {
    return { view: this.create(), stamp: 0, label: '', alpha: Number.NaN, labelVisible: null };
  }

  private release(eid: number, slot: Slot<V>): void {
    this.active.delete(eid);
    slot.view.setVisible(false);
    if (this.pool.length < this.poolMax) this.pool.push(slot);
    else slot.view.destroy();
  }
}
