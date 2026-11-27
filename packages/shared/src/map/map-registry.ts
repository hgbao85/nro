// Danh sách map của game (GĐ1: 2 map, MASTER_SPEC.md Phần 5.2) và registry đã validate.
// Server (MapModule) đọc file theo MAP_FILES rồi gọi createMapRegistry; client dùng MAP_IDS cho manifest/bản đồ thế giới.
import { MapIssueCode, MapIssueList, MapValidationError } from './map-issues';
import type { MapIssue } from './map-issues';
import type { MapSource, ParsedMap } from './map-types';
import { validateMapSources } from './validate-map';

export const MAP_IDS = ['dawn_village', 'windy_meadow'] as const;
export type MapId = (typeof MAP_IDS)[number];

/** Map khởi đầu của nhân vật mới; cũng là nơi đặt lại khi `mapId` đã lưu không còn trong registry. */
export const DEFAULT_MAP_ID: MapId = 'dawn_village';

/** Tên file trong `packages/shared/content/maps/`. */
export const MAP_FILES: Readonly<Record<MapId, string>> = {
  dawn_village: 'dawn_village.tmj',
  windy_meadow: 'windy_meadow.tmj',
};

export function isMapId(value: string): value is MapId {
  return (MAP_IDS as readonly string[]).includes(value);
}

export interface MapRegistry {
  readonly ids: readonly MapId[];
  get(mapId: MapId): ParsedMap;
  /** Tra theo chuỗi chưa kiểm (ví dụ `mapId` đọc từ DB); không có thì `undefined`. */
  find(mapId: string): ParsedMap | undefined;
}

function checkIds(sources: readonly MapSource[]): MapIssue[] {
  const issues: MapIssue[] = [];
  const given = new Set(sources.map((s) => s.mapId));
  for (const source of sources) {
    if (!isMapId(source.mapId)) {
      const list = new MapIssueList(source.mapId);
      list.add(MapIssueCode.REGISTRY_MISMATCH, 'map', `mapId không có trong MAP_IDS (${MAP_IDS.join(', ')})`);
      issues.push(...list.items);
    }
  }
  for (const id of MAP_IDS) {
    if (!given.has(id)) {
      const list = new MapIssueList(id);
      list.add(MapIssueCode.REGISTRY_MISMATCH, 'map', `thiếu file ${MAP_FILES[id]}`);
      issues.push(...list.items);
    }
  }
  return issues;
}

/** Parse + validate đủ bộ MAP_IDS; ném MapValidationError (kèm mọi lỗi) nếu có lỗi. */
export function createMapRegistry(sources: readonly MapSource[]): MapRegistry {
  const idIssues = checkIds(sources);
  const { maps, issues } = validateMapSources(sources);
  const all = [...idIssues, ...issues];
  if (all.length > 0) throw new MapValidationError(all);
  const byId = new Map<string, ParsedMap>(maps);
  return {
    ids: MAP_IDS,
    get(mapId: MapId): ParsedMap {
      const map = byId.get(mapId);
      if (map === undefined) throw new Error(`Map "${mapId}" chưa được nạp`);
      return map;
    },
    find(mapId: string): ParsedMap | undefined {
      return isMapId(mapId) ? byId.get(mapId) : undefined;
    },
  };
}
