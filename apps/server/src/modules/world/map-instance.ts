// Một khu (instance) của một map (ARCHITECTURE.md mục 10.1, D-38): danh sách entity (LOADING + ACTIVE + LINKDEAD),
// lưới AOI 512 px chỉ chứa entity hiển thị được, room Socket.IO `map:{mapId}:{instanceNo}`.
import { formatInstanceId, type MapId, mapRoomOf } from '@dw/shared';
import type { LoadedMap } from '../map';
import { AoiGrid } from './aoi-grid';
import type { PlayerEntity } from './player-entity';

export class MapInstance {
  readonly mapId: MapId;
  readonly instanceNo: number;
  /** `{mapId}:{instanceNo}` (PROTOCOL.md mục 5.8). */
  readonly instanceId: string;
  /** `map:{instanceId}`. */
  readonly room: string;
  readonly map: LoadedMap;
  readonly grid: AoiGrid;
  /** Mốc đơn điệu lúc housekeeping thấy khu trống lần đầu; null khi có người. */
  emptySince: number | null = null;

  private readonly entities = new Map<number, PlayerEntity>();
  private sorted: readonly PlayerEntity[] | null = null;

  constructor(map: LoadedMap, instanceNo: number) {
    this.mapId = map.mapId;
    this.instanceNo = instanceNo;
    this.instanceId = formatInstanceId(map.mapId, instanceNo);
    this.room = mapRoomOf(this.instanceId);
    this.map = map;
    this.grid = new AoiGrid();
  }

  /** Số chỗ đang dùng: LOADING + ACTIVE + LINKDEAD (mục 10.1). */
  get occupancy(): number {
    return this.entities.size;
  }

  get(eid: number): PlayerEntity | undefined {
    return this.entities.get(eid);
  }

  add(e: PlayerEntity): void {
    this.entities.set(e.eid, e);
    this.sorted = null;
    this.emptySince = null;
  }

  /** Gỡ khỏi khu và khỏi lưới AOI; entity khác cùng eid (không thể xảy ra) thì không đụng. */
  remove(e: PlayerEntity): void {
    if (this.entities.get(e.eid) === e) {
      this.entities.delete(e.eid);
      this.sorted = null;
    }
    this.grid.remove(e.eid);
  }

  /** Entity theo eid tăng dần (thứ tự duyệt trong tick, A-211); mảng được cache tới lần add/remove kế tiếp. */
  entitiesByEid(): readonly PlayerEntity[] {
    this.sorted ??= [...this.entities.values()].sort((a, b) => a.eid - b.eid);
    return this.sorted;
  }

  /** Người khác thấy được: ACTIVE hoặc LINKDEAD (LOADING không nằm trong lưới, mục 10.3). */
  isVisible(e: PlayerEntity): boolean {
    return e.lifecycle === 'ACTIVE' || e.lifecycle === 'LINKDEAD';
  }
}
