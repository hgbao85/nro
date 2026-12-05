import { PLAYER_HITBOX_H, PLAYER_HITBOX_W } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { readMapSources } from './map-sources';
import { MapService } from './map.service';
import { resolveLoadPosition } from './position-resolver';

const maps = new MapService(readMapSources());
const HALF_W = PLAYER_HITBOX_W / 2;

describe('resolveLoadPosition (ARCHITECTURE.md mục 12 quy tắc 4, DATABASE.md mục 11.4)', () => {
  it('vị trí hợp lệ giữ nguyên, kể cả hướng mặt', () => {
    const r = resolveLoadPosition(maps, { mapId: 'dawn_village', x: 1234.5, y: 512, facing: 'left' });
    expect(r).toMatchObject({ x: 1234.5, y: 512, facing: 'left', reset: null });
    expect(r.map.mapId).toBe('dawn_village');
  });

  it('mapId không có trong registry → spawn default của dawn_village, unknown_map', () => {
    const r = resolveLoadPosition(maps, { mapId: 'map_cu', x: 100, y: 100, facing: 'left' });
    expect(r.map.mapId).toBe('dawn_village');
    expect(r).toMatchObject({ x: 400, y: 512, facing: 'right', reset: 'unknown_map' });
  });

  it.each([
    ['x NaN', Number.NaN, 512],
    ['y vô cực', 500, Number.POSITIVE_INFINITY],
    ['x < nửa hitbox', HALF_W - 0.01, 512],
    ['x > rộng − nửa hitbox', 4480 - HALF_W + 0.01, 640],
    ['y < cao hitbox', 500, PLAYER_HITBOX_H - 1],
    ['y > đáy map', 500, 768.5],
  ])('%s → spawn default của chính map đó, out_of_bounds', (_label, x, y) => {
    const r = resolveLoadPosition(maps, { mapId: 'windy_meadow', x, y, facing: 'left' });
    expect(r.map.mapId).toBe('windy_meadow');
    expect(r).toMatchObject({ x: 336, y: 640, facing: 'right', reset: 'out_of_bounds' });
  });

  it('mép biên đúng bằng giới hạn vẫn hợp lệ nếu không chồng tile rắn', () => {
    expect(resolveLoadPosition(maps, { mapId: 'dawn_village', x: HALF_W, y: 512, facing: 'right' }).reset).toBeNull();
    expect(
      resolveLoadPosition(maps, { mapId: 'dawn_village', x: 3840 - HALF_W, y: 512, facing: 'right' }).reset,
    ).toBeNull();
  });

  it('hitbox chồng tile rắn → spawn default của map đó, in_solid', () => {
    const r = resolveLoadPosition(maps, { mapId: 'dawn_village', x: 1000, y: 600, facing: 'left' });
    expect(r.map.mapId).toBe('dawn_village');
    expect(r).toMatchObject({ x: 400, y: 512, facing: 'right', reset: 'in_solid' });
  });

  it('MapService.resolveLoadPosition dùng cùng luật', () => {
    expect(maps.resolveLoadPosition({ mapId: 'x', x: 0, y: 0, facing: 'left' }).reset).toBe('unknown_map');
  });
});
