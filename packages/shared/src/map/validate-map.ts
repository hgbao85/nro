// Validator dùng chung (MASTER_SPEC.md Phần 5.3, chạy trong test CI và khi server khởi động):
// cấu trúc (parse-tiled-map.ts) + spawn `default`, spawn không trong tile rắn/không chồng portal/đứng trên nền,
// object nằm trong map, portal trỏ tới map và spawn có thật.
import type { MapIssue } from './map-issues';
import { MapIssueCode, MapIssueList, MapValidationError, objectLabel } from './map-issues';
import {
  collisionValuesInRect,
  findSpawn,
  isStandingOnGround,
  mapBounds,
  playerHitboxAt,
  rectInside,
  rectsOverlap,
} from './map-geometry';
import type { MapRect, MapSource, ParsedMap } from './map-types';
import { CollisionCell, DEFAULT_SPAWN_NAME, MapLayer } from './map-types';
import { parseTiledMap } from './parse-tiled-map';

function checkSpawns(map: ParsedMap, issues: MapIssueList): void {
  if (findSpawn(map, DEFAULT_SPAWN_NAME) === undefined) {
    issues.add(
      MapIssueCode.SPAWN_DEFAULT_MISSING,
      `layer "${MapLayer.SPAWNS}"`,
      `thiếu spawn "${DEFAULT_SPAWN_NAME}" (mọi map phải có, A-81)`,
    );
  }
  for (const spawn of map.spawns) {
    const label = objectLabel('spawn', spawn.name, spawn.id);
    const box = playerHitboxAt(spawn.x, spawn.y);
    if (!rectInside(box, mapBounds(map))) {
      issues.add(MapIssueCode.OBJECT_OUT_OF_BOUNDS, label, `hitbox tại (${spawn.x}, ${spawn.y}) vượt ra ngoài map`);
      continue;
    }
    const cells = collisionValuesInRect(map.collision, box, map.tileSize);
    if (cells.has(CollisionCell.SOLID)) {
      issues.add(MapIssueCode.SPAWN_IN_SOLID, label, `hitbox tại (${spawn.x}, ${spawn.y}) nằm trong tile rắn`);
    } else if (cells.has(CollisionCell.ONE_WAY)) {
      issues.add(
        MapIssueCode.SPAWN_IN_SOLID,
        label,
        `hitbox tại (${spawn.x}, ${spawn.y}) chồng lên platform một chiều`,
      );
    } else if (!isStandingOnGround(map, spawn.x, spawn.y)) {
      issues.add(
        MapIssueCode.SPAWN_NOT_ON_GROUND,
        label,
        `chân tại (${spawn.x}, ${spawn.y}) phải đặt đúng mặt trên của ô rắn hoặc platform`,
      );
    }
    for (const portal of map.portals) {
      if (rectsOverlap(box, portal)) {
        issues.add(
          MapIssueCode.SPAWN_ON_PORTAL,
          label,
          `hitbox tại (${spawn.x}, ${spawn.y}) chồng lên ${objectLabel('portal', portal.name, portal.id)}`,
        );
      }
    }
  }
}

function checkInside(map: ParsedMap, rect: MapRect, label: string, issues: MapIssueList): void {
  if (!rectInside(rect, mapBounds(map))) {
    const where = `(${rect.x}, ${rect.y}, ${rect.width}×${rect.height})`;
    issues.add(MapIssueCode.OBJECT_OUT_OF_BOUNDS, label, `${where} nằm ngoài map ${map.widthPx}×${map.heightPx} px`);
  }
}

function checkPortals(
  map: ParsedMap,
  knownMapIds: ReadonlySet<string>,
  maps: ReadonlyMap<string, ParsedMap>,
  issues: MapIssueList,
): void {
  for (const portal of map.portals) {
    const label = objectLabel('portal', portal.name, portal.id);
    checkInside(map, portal, label, issues);
    if (!knownMapIds.has(portal.targetMap)) {
      issues.add(MapIssueCode.PORTAL_TARGET_MAP, label, `targetMap "${portal.targetMap}" không có trong bộ map`);
      continue;
    }
    const target = maps.get(portal.targetMap);
    // Map đích parse lỗi thì lỗi đã được báo ở map đó; không báo thêm lỗi dây chuyền.
    if (target !== undefined && findSpawn(target, portal.targetSpawn) === undefined) {
      issues.add(
        MapIssueCode.PORTAL_TARGET_SPAWN,
        label,
        `targetSpawn "${portal.targetSpawn}" không có trong map "${portal.targetMap}"`,
      );
    }
  }
}

/** Kiểm ngữ nghĩa một map đã parse, trong bối cảnh cả bộ map (để kiểm portal). */
export function validateMap(
  map: ParsedMap,
  maps: ReadonlyMap<string, ParsedMap>,
  knownMapIds: ReadonlySet<string> = new Set(maps.keys()),
): MapIssue[] {
  const issues = new MapIssueList(map.mapId);
  checkSpawns(map, issues);
  checkPortals(map, knownMapIds, maps, issues);
  for (const zone of map.zones) checkInside(map, zone, objectLabel('zone', zone.name, zone.id), issues);
  for (const d of map.decor) {
    checkInside(map, { x: d.x, y: d.y, width: 0, height: 0 }, objectLabel('decor', d.name, d.id), issues);
  }
  return issues.items;
}

export interface MapSetResult {
  readonly maps: ReadonlyMap<string, ParsedMap>;
  readonly issues: readonly MapIssue[];
}

/** Parse + validate cả bộ map; không ném lỗi, trả mọi lỗi tìm được. */
export function validateMapSources(sources: readonly MapSource[]): MapSetResult {
  const issues: MapIssue[] = [];
  const maps = new Map<string, ParsedMap>();
  const knownMapIds = new Set<string>();
  for (const source of sources) {
    if (knownMapIds.has(source.mapId)) {
      const list = new MapIssueList(source.mapId);
      list.add(MapIssueCode.REGISTRY_MISMATCH, 'map', 'mapId bị nạp hai lần');
      issues.push(...list.items);
      continue;
    }
    knownMapIds.add(source.mapId);
    const result = parseTiledMap(source.mapId, source.json);
    if (result.ok) maps.set(source.mapId, result.map);
    else issues.push(...result.issues);
  }
  for (const map of maps.values()) issues.push(...validateMap(map, maps, knownMapIds));
  return { maps, issues };
}

/** Như validateMapSources nhưng ném MapValidationError khi có lỗi (server dừng khởi động). */
export function loadMapSet(sources: readonly MapSource[]): ReadonlyMap<string, ParsedMap> {
  const { maps, issues } = validateMapSources(sources);
  if (issues.length > 0) throw new MapValidationError(issues);
  return maps;
}
