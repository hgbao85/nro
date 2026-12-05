// Bố cục Bản đồ thế giới (C10.4, A-221): mỗi map của MAP_IDS đúng một nút nằm trong khung; đường nối trùng đúng tập
// portal trong các `.tmj` (đọc nguyên văn bằng `?raw`, parse bằng parser dùng chung); trái/phải khớp phía của portal.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import windyMeadowRaw from '@dw/shared/content/maps/windy_meadow.tmj?raw';
import { MAP_IDS, parseTiledMap, type MapId, type ParsedMap } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  findWorldMapNode,
  linkKey,
  nodePercent,
  WORLD_MAP_LINKS,
  WORLD_MAP_NODES,
  WORLD_MAP_VIEW,
  worldMapSegments,
} from './world-map-layout';

const RAW: Readonly<Record<MapId, string>> = { dawn_village: dawnVillageRaw, windy_meadow: windyMeadowRaw };

function parsed(mapId: MapId): ParsedMap {
  const result = parseTiledMap(mapId, JSON.parse(RAW[mapId]) as unknown);
  if (!result.ok) throw new Error(`map ${mapId} lỗi: ${JSON.stringify(result.issues)}`);
  return result.map;
}

const MAPS: readonly ParsedMap[] = MAP_IDS.map(parsed);

describe('world-map-layout', () => {
  it('mỗi map của MAP_IDS có đúng một nút, nằm trong khung nhìn', () => {
    expect(WORLD_MAP_NODES.map((n) => n.mapId).sort()).toEqual([...MAP_IDS].sort());
    for (const node of WORLD_MAP_NODES) {
      expect(node.x).toBeGreaterThan(0);
      expect(node.x).toBeLessThan(WORLD_MAP_VIEW.width);
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(WORLD_MAP_VIEW.height);
    }
  });

  it('đường nối trùng đúng tập portal trong các .tmj (vô hướng, không trùng lặp)', () => {
    const fromPortals = new Set(MAPS.flatMap((m) => m.portals.map((p) => linkKey(m.mapId, p.targetMap))));
    const declared = WORLD_MAP_LINKS.map((l) => linkKey(l.a, l.b));
    expect(new Set(declared).size).toBe(declared.length);
    expect([...declared].sort()).toEqual([...fromPortals].sort());
    expect(worldMapSegments()).toHaveLength(WORLD_MAP_LINKS.length);
  });

  it('portal ở nửa phải của map thì map đích nằm bên phải trên sơ đồ (và ngược lại)', () => {
    for (const map of MAPS) {
      const source = findWorldMapNode(map.mapId);
      for (const portal of map.portals) {
        const target = findWorldMapNode(portal.targetMap);
        if (source === undefined || target === undefined) throw new Error(`thiếu nút cho ${portal.targetMap}`);
        const onRight = portal.x + portal.width / 2 > map.widthPx / 2;
        expect(target.x > source.x).toBe(onRight);
      }
    }
  });

  it('linkKey không phụ thuộc thứ tự; nodePercent theo phần trăm khung', () => {
    expect(linkKey('windy_meadow', 'dawn_village')).toBe(linkKey('dawn_village', 'windy_meadow'));
    expect(nodePercent({ mapId: 'dawn_village', x: 160, y: 40 })).toEqual({ left: '50%', top: '25%' });
    expect(findWorldMapNode('future_map')).toBeUndefined();
  });
});
