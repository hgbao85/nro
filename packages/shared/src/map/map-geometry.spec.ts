// map-geometry và mô hình "chơi được" của bộ sinh map (content/maps/tools/reachability.ts) trên lưới tự vẽ.
import { describe, expect, it } from 'vitest';
import { analyzeReachability } from '../../content/maps/tools/reachability';
import { collisionValuesInRect, isStandingOnGround, playerHitboxAt, rectInside, rectsOverlap } from './map-geometry';
import type { ParsedMap } from './map-types';

/** Lưới ASCII: '#' rắn, '=' platform một chiều, ' ' hoặc '.' trống. */
function gridMap(rows: readonly string[]): ParsedMap {
  const widthTiles = rows[0]?.length ?? 0;
  const heightTiles = rows.length;
  const values = Uint8Array.from(rows.join(''), (ch) => (ch === '#' ? 1 : ch === '=' ? 2 : 0));
  return {
    mapId: 'grid',
    widthTiles,
    heightTiles,
    tileSize: 32,
    widthPx: widthTiles * 32,
    heightPx: heightTiles * 32,
    properties: { displayName: 'x', bgTheme: 'x', parallaxFar: 'x', parallaxNear: 'x', music: 'x', version: 1 },
    collision: { widthTiles, heightTiles, values },
    spawns: [],
    portals: [],
    zones: [],
    decor: [],
  };
}

describe('map-geometry', () => {
  it('hitbox 20×44 gốc ở giữa chân; chỉ chạm cạnh không tính là chồng', () => {
    expect(playerHitboxAt(100, 200)).toEqual({ x: 90, y: 156, width: 20, height: 44 });
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectsOverlap(a, { x: 10, y: 0, width: 5, height: 5 })).toBe(false);
    expect(rectsOverlap(a, { x: 9, y: 9, width: 5, height: 5 })).toBe(true);
    expect(rectInside({ x: 0, y: 0, width: 10, height: 10 }, a)).toBe(true);
    expect(rectInside({ x: 1, y: 0, width: 10, height: 10 }, a)).toBe(false);
  });

  it('tra collision trong hình chữ nhật và kiểm đứng trên nền', () => {
    const map = gridMap(['    ', ' =  ', '    ', '####']);
    expect([...collisionValuesInRect(map.collision, playerHitboxAt(48, 96), 32)]).toEqual([2]);
    expect([...collisionValuesInRect(map.collision, playerHitboxAt(80, 96), 32)]).toEqual([]);
    expect(isStandingOnGround(map, 80, 96)).toBe(true);
    expect(isStandingOnGround(map, 48, 32)).toBe(true); // trên platform
    expect(isStandingOnGround(map, 80, 95)).toBe(false); // chân không đúng mặt ô
    expect(isStandingOnGround(map, 80, 64)).toBe(false); // lơ lửng
  });
});

describe('mô hình tới được (nhảy tối đa 3 ô)', () => {
  const reachableRows = (map: ParsedMap, startCol: number, startRow: number): Set<string> => {
    const r = analyzeReachability(map, startCol, startRow);
    return new Set([...r.reachable].map((c) => `${c % map.widthTiles},${Math.floor(c / map.widthTiles)}`));
  };

  it('platform cao 3 ô tới được, cao 4 ô thì không; tầng 2 tới được từ tầng 1', () => {
    const three = gridMap(['      ', '      ', '==    ', '      ', '      ', '######']);
    expect(reachableRows(three, 0, 5).has('0,2')).toBe(true);
    const four = gridMap(['      ', '==    ', '      ', '      ', '      ', '######']);
    expect(reachableRows(four, 0, 5).has('0,1')).toBe(false);
    const stacked = gridMap(['   ==   ', '        ', '        ', '  ==    ', '        ', '        ', '########']);
    expect(reachableRows(stacked, 0, 6).has('4,0')).toBe(true);
  });

  it('vách rắn cao 3 ô leo được, cao 4 ô thì không', () => {
    const low = gridMap(['      ', '      ', '   ###', '   ###', '   ###', '######']);
    expect(reachableRows(low, 0, 5).has('4,2')).toBe(true);
    const high = gridMap(['      ', '   ###', '   ###', '   ###', '   ###', '######']);
    expect(reachableRows(high, 0, 5).has('4,1')).toBe(false);
  });

  it('hố rộng 3 ô nhảy qua được và quay về được; hố sâu có vách cao là chỗ kẹt', () => {
    const gap = gridMap(['        ', '        ', '        ', '        ', '##   ###', '##   ###']);
    const r = analyzeReachability(gap, 0, 4);
    expect(r.reachable.has(4 * 8 + 6)).toBe(true);
    expect(r.canReturn.has(4 * 8 + 6)).toBe(true);
    const wide = gridMap(['          ', '          ', '          ', '          ', '##      ##', '##      ##']);
    expect(analyzeReachability(wide, 0, 4).reachable.has(4 * 10 + 8)).toBe(false); // hố 6 ô: rơi khỏi đáy
    const well = gridMap([
      '        ',
      '        ',
      '        ',
      '###  ###',
      '###  ###',
      '###  ###',
      '###  ###',
      '########',
    ]);
    const w = analyzeReachability(well, 0, 3);
    const bottom = 7 * 8 + 3;
    expect(w.reachable.has(bottom)).toBe(true);
    expect(w.canReturn.has(bottom)).toBe(false);
  });
});
