// Hai map thật của GĐ1 (P1-12): đọc file .tmj bằng fs, chạy validator và kiểm thiết kế theo MASTER_SPEC.md Phần 5.2.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyzeReachability } from '../../content/maps/tools/reachability';
import { findSpawn, playerHitboxAt, rectsOverlap } from './map-geometry';
import { createMapRegistry, DEFAULT_MAP_ID, MAP_FILES, MAP_IDS } from './map-registry';
import type { MapId } from './map-registry';
import type { ParsedMap } from './map-types';
import { CollisionCell, DEFAULT_SPAWN_NAME } from './map-types';
import { validateMapSources } from './validate-map';

function readMapJson(mapId: MapId): unknown {
  const url = new URL(`../../content/maps/${MAP_FILES[mapId]}`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown;
}

const sources = MAP_IDS.map((mapId) => ({ mapId, json: readMapJson(mapId) }));

describe('map thật trong content/maps', () => {
  it('validator không báo lỗi nào', () => {
    expect(validateMapSources(sources).issues).toEqual([]);
  });

  const registry = createMapRegistry(sources);
  const dawn = registry.get('dawn_village');
  const meadow = registry.get('windy_meadow');

  it('map mặc định là dawn_village', () => {
    expect(DEFAULT_MAP_ID).toBe('dawn_village');
    expect(registry.find('nowhere')).toBeUndefined();
  });

  it('kích thước, tên hiển thị và thuộc tính theo bảng Phần 5.2', () => {
    expect([dawn.widthTiles, dawn.heightTiles, dawn.widthPx, dawn.heightPx]).toEqual([120, 20, 3840, 640]);
    expect([meadow.widthTiles, meadow.heightTiles, meadow.widthPx, meadow.heightPx]).toEqual([140, 24, 4480, 768]);
    expect(dawn.properties).toEqual({
      displayName: 'Làng Bình Minh',
      bgTheme: 'village',
      parallaxFar: 'bg_village_far',
      parallaxNear: 'bg_village_near',
      music: 'bgm_village',
      version: 1,
    });
    expect(meadow.properties).toEqual({
      displayName: 'Đồng Cỏ Gió',
      bgTheme: 'meadow',
      parallaxFar: 'bg_meadow_far',
      parallaxNear: 'bg_meadow_near',
      music: 'bgm_meadow',
      version: 1,
    });
  });

  it('dawn_village rộng ≥ 3 lần bán kính ra AOI 1200 px (D-09)', () => {
    expect(dawn.widthPx).toBeGreaterThanOrEqual(3 * 1200);
  });

  it('spawn và portal đúng tên, minLevel 1, portal ở đúng mép', () => {
    expect(dawn.spawns.map((s) => s.name).sort()).toEqual([DEFAULT_SPAWN_NAME, 'from_windy_meadow']);
    expect(meadow.spawns.map((s) => s.name).sort()).toEqual([DEFAULT_SPAWN_NAME, 'from_dawn_village']);
    const [toMeadow] = dawn.portals;
    const [toDawn] = meadow.portals;
    expect(dawn.portals).toHaveLength(1);
    expect(meadow.portals).toHaveLength(1);
    expect(toMeadow).toMatchObject({ name: 'to_windy_meadow', targetMap: 'windy_meadow', minLevel: 1 });
    expect(toMeadow).toMatchObject({ targetSpawn: 'from_dawn_village' });
    expect(toDawn).toMatchObject({ name: 'to_dawn_village', targetMap: 'dawn_village', minLevel: 1 });
    expect(toDawn).toMatchObject({ targetSpawn: 'from_windy_meadow' });
    expect((toMeadow?.x ?? 0) + (toMeadow?.width ?? 0)).toBe(dawn.widthPx); // mép phải
    expect(toDawn?.x).toBe(0); // mép trái
  });

  it('dawn_village: một vùng safe phủ toàn map', () => {
    expect(dawn.zones).toHaveLength(1);
    expect(dawn.zones[0]).toMatchObject({ type: 'safe', x: 0, y: 0, width: dawn.widthPx, height: dawn.heightPx });
  });

  it('windy_meadow: vùng safe chứa cổng và các spawn, phần còn lại là combat', () => {
    const safe = meadow.zones.filter((z) => z.type === 'safe');
    const combat = meadow.zones.filter((z) => z.type === 'combat');
    expect(safe).toHaveLength(1);
    expect(combat.length).toBeGreaterThan(0);
    const gate = safe[0];
    expect(gate).toBeDefined();
    if (gate === undefined) return;
    for (const portal of meadow.portals) expect(rectsOverlap(gate, portal)).toBe(true);
    for (const s of meadow.spawns) expect(rectsOverlap(gate, playerHitboxAt(s.x, s.y))).toBe(true);
    const covered = meadow.zones.reduce((sum, z) => sum + z.width * z.height, 0);
    expect(covered).toBe(meadow.widthPx * meadow.heightPx);
  });

  it('windy_meadow có platform một chiều ở ≥ 3 tầng khác nhau và có đồi', () => {
    const rows = new Set<number>();
    meadow.collision.values.forEach((v, i) => {
      if (v === CollisionCell.ONE_WAY) rows.add(Math.floor(i / meadow.widthTiles));
    });
    expect(rows.size).toBeGreaterThanOrEqual(3);
    const tops = new Set<number>();
    for (let col = 0; col < meadow.widthTiles; col++) {
      for (let row = 0; row < meadow.heightTiles; row++) {
        if (meadow.collision.values[row * meadow.widthTiles + col] === CollisionCell.SOLID) {
          tops.add(row);
          break;
        }
      }
    }
    expect(tops.size).toBeGreaterThanOrEqual(3); // mặt đất có nhiều độ cao
  });

  it('windy_meadow có ≥ 2400 px nền phẳng liền từ mép trái (phép đo tốc độ 10 s của QA)', () => {
    const groundRow = meadow.spawns[0] === undefined ? 0 : meadow.spawns[0].y / meadow.tileSize;
    let flat = 0;
    while (flat < meadow.widthTiles && isFlatColumn(meadow, flat, groundRow)) flat++;
    expect(flat * meadow.tileSize).toBeGreaterThanOrEqual(2400);
  });

  it('decor chỉ dùng texture có trong manifest của map (ASSETS.md mục 4.12)', () => {
    expect(new Set(dawn.decor.map((d) => d.kind))).toEqual(new Set(['house', 'sign', 'tree']));
    expect(new Set(meadow.decor.map((d) => d.kind))).toEqual(new Set(['rock', 'tree']));
  });

  describe.each(MAP_IDS.map((id) => [id] as const))('%s chơi được bằng đi bộ + nhảy 106 px', (mapId) => {
    const map = registry.get(mapId);
    const start = findSpawn(map, DEFAULT_SPAWN_NAME);
    const startCol = Math.floor((start?.x ?? 0) / map.tileSize);
    const startRow = (start?.y ?? 0) / map.tileSize;
    const reach = analyzeReachability(map, startCol, startRow);
    const cellOf = (x: number, y: number): number => (y / map.tileSize) * map.widthTiles + Math.floor(x / map.tileSize);

    it('tới được mọi spawn từ spawn default', () => {
      for (const s of map.spawns) expect(reach.reachable.has(cellOf(s.x, s.y)), s.name).toBe(true);
    });

    it('tới được mọi portal', () => {
      for (const portal of map.portals) {
        const touching = [...reach.reachable].some((cell) => {
          const col = cell % map.widthTiles;
          const row = Math.floor(cell / map.widthTiles);
          return rectsOverlap(playerHitboxAt(col * map.tileSize + map.tileSize / 2, row * map.tileSize), portal);
        });
        expect(touching, portal.name).toBe(true);
      }
    });

    it('mọi chỗ đứng (đất, đồi, mọi tầng platform) đều tới được và quay về được spawn default', () => {
      const unreachable = reach.standCells.filter((c) => !reach.reachable.has(c));
      const stuck = reach.standCells.filter((c) => !reach.canReturn.has(c));
      expect(unreachable.map((c) => describeCell(map, c))).toEqual([]);
      expect(stuck.map((c) => describeCell(map, c))).toEqual([]);
    });
  });
});

function isFlatColumn(map: ParsedMap, col: number, groundRow: number): boolean {
  for (let row = 0; row < map.heightTiles; row++) {
    const v = map.collision.values[row * map.widthTiles + col];
    if (row < groundRow && v === CollisionCell.SOLID) return false;
    if (row >= groundRow && v !== CollisionCell.SOLID) return false;
  }
  return true;
}

function describeCell(map: ParsedMap, cell: number): string {
  return `(cột ${cell % map.widthTiles}, hàng ${Math.floor(cell / map.widthTiles)})`;
}
