// Xếp khu (ARCHITECTURE.md mục 10.1, D-38): khu 1 của mỗi map tạo lúc khởi động, không bao giờ huỷ; vào map thì chọn
// khu đầu tiên (instanceNo tăng dần) còn chỗ, hết chỗ thì tạo khu với số nhỏ nhất chưa dùng ≤ MAX_INSTANCES_PER_MAP;
// khu số ≥ 2 trống liên tục INSTANCE_EMPTY_REAP_MS thì huỷ (AR-11). Sức chứa tính cả LOADING và LINKDEAD.
import type { MapId } from '@dw/shared';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { MapService } from '../map';
import { MapInstance } from './map-instance';
import type { PlayerEntity } from './player-entity';
import { INSTANCE_EMPTY_REAP_MS } from './world.constants';

const NONE: readonly PlayerEntity[] = Object.freeze([]);

@Injectable()
export class MapInstanceManager implements OnModuleInit {
  /** Khu của từng map, sắp theo instanceNo tăng dần. */
  private readonly byMap = new Map<MapId, MapInstance[]>();
  private readonly byId = new Map<string, MapInstance>();
  private orderedCache: readonly MapInstance[] | null = null;

  constructor(
    private readonly maps: MapService,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    for (const mapId of this.maps.ids) this.list(mapId);
  }

  /** Mọi khu theo thứ tự MAP_IDS rồi instanceNo tăng dần (A-211); mảng cache tới lần tạo/huỷ khu kế tiếp. */
  ordered(): readonly MapInstance[] {
    if (this.orderedCache === null) {
      const out: MapInstance[] = [];
      for (const mapId of this.maps.ids) out.push(...this.list(mapId));
      this.orderedCache = out;
    }
    return this.orderedCache;
  }

  get(instanceId: string): MapInstance | undefined {
    return this.byId.get(instanceId);
  }

  /** Còn chỗ (khu có sẵn hoặc tạo được khu mới) khi `freeing` (entity sắp bị gỡ) đã rời đi. */
  canPlace(mapId: MapId, freeing: readonly PlayerEntity[] = NONE): boolean {
    return this.firstWithRoom(mapId, freeing) !== null || this.smallestUnusedNo(mapId) !== null;
  }

  /** Khu cho một entity vào map (đăng nhập, portal); null khi mọi khu đều đầy và đã đủ MAX_INSTANCES_PER_MAP. */
  reserve(mapId: MapId, freeing: readonly PlayerEntity[] = NONE): MapInstance | null {
    const existing = this.firstWithRoom(mapId, freeing);
    if (existing !== null) return existing;
    const no = this.smallestUnusedNo(mapId);
    return no === null ? null : this.create(mapId, no);
  }

  /** Housekeeping: khu ≥ 2 trống liên tục ≥ INSTANCE_EMPTY_REAP_MS thì huỷ. */
  reapEmpty(nowMs: number): void {
    for (const inst of [...this.ordered()]) {
      if (inst.occupancy > 0) {
        inst.emptySince = null;
        continue;
      }
      inst.emptySince ??= nowMs;
      if (inst.instanceNo >= 2 && nowMs - inst.emptySince >= INSTANCE_EMPTY_REAP_MS) this.destroy(inst);
    }
  }

  private isFull(inst: MapInstance, freeing: readonly PlayerEntity[]): boolean {
    let freed = 0;
    for (const e of freeing) if (e.instance === inst && inst.get(e.eid) === e) freed += 1;
    return inst.occupancy - freed >= this.config.MAP_INSTANCE_CAPACITY;
  }

  private firstWithRoom(mapId: MapId, freeing: readonly PlayerEntity[]): MapInstance | null {
    for (const inst of this.list(mapId)) if (!this.isFull(inst, freeing)) return inst;
    return null;
  }

  private smallestUnusedNo(mapId: MapId): number | null {
    const used = new Set(this.list(mapId).map((i) => i.instanceNo));
    for (let no = 1; no <= this.config.MAX_INSTANCES_PER_MAP; no++) if (!used.has(no)) return no;
    return null;
  }

  /** Khu của map (tạo khu 1 ở lần đầu, kể cả khi dùng trước `onModuleInit`). */
  private list(mapId: MapId): readonly MapInstance[] {
    const list = this.byMap.get(mapId);
    if (list !== undefined) return list;
    this.byMap.set(mapId, []);
    this.create(mapId, 1);
    return this.byMap.get(mapId) ?? [];
  }

  private create(mapId: MapId, instanceNo: number): MapInstance {
    const inst = new MapInstance(this.maps.get(mapId), instanceNo);
    const list = this.byMap.get(mapId) ?? [];
    list.push(inst);
    list.sort((a, b) => a.instanceNo - b.instanceNo);
    this.byMap.set(mapId, list);
    this.byId.set(inst.instanceId, inst);
    this.orderedCache = null;
    return inst;
  }

  private destroy(inst: MapInstance): void {
    const list = this.byMap.get(inst.mapId);
    if (list === undefined) return;
    const i = list.indexOf(inst);
    if (i >= 0) list.splice(i, 1);
    this.byId.delete(inst.instanceId);
    this.orderedCache = null;
  }
}
