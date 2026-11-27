// map-registry: chỉ nhận đúng bộ MAP_IDS; tra cứu theo id đã kiểm và chưa kiểm.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MapValidationError } from './map-issues';
import { createMapRegistry, DEFAULT_MAP_ID, isMapId, MAP_FILES, MAP_IDS } from './map-registry';

function readJson(relative: string): unknown {
  return JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as unknown;
}

const realSources = MAP_IDS.map((mapId) => ({ mapId, json: readJson(`../../content/maps/${MAP_FILES[mapId]}`) }));

function registryError(sources: Parameters<typeof createMapRegistry>[0]): MapValidationError {
  try {
    createMapRegistry(sources);
  } catch (err) {
    if (err instanceof MapValidationError) return err;
    throw err;
  }
  throw new Error('createMapRegistry phải ném MapValidationError');
}

describe('map-registry', () => {
  it('MAP_IDS, MAP_FILES và DEFAULT_MAP_ID nhất quán', () => {
    expect(MAP_IDS).toEqual(['dawn_village', 'windy_meadow']);
    expect(Object.keys(MAP_FILES).sort()).toEqual([...MAP_IDS].sort());
    expect(isMapId(DEFAULT_MAP_ID)).toBe(true);
    expect(isMapId('dawn_village')).toBe(true);
    expect(isMapId('Dawn_Village')).toBe(false);
    expect(isMapId('__proto__')).toBe(false);
  });

  it('createMapRegistry nạp đủ 2 map thật', () => {
    const registry = createMapRegistry(realSources);
    expect(registry.ids).toEqual(MAP_IDS);
    expect(registry.get('windy_meadow').mapId).toBe('windy_meadow');
    expect(registry.find('dawn_village')?.widthTiles).toBe(120);
    expect(registry.find('alpha')).toBeUndefined();
  });

  it('thiếu một map trong MAP_IDS → lỗi nêu tên file thiếu', () => {
    const [first] = realSources;
    if (first === undefined) throw new Error('thiếu map thật');
    const err = registryError([first]);
    const codes = err.issues.map((i) => `${i.code} ${i.mapId}`);
    expect(codes).toContain('REGISTRY_MISMATCH windy_meadow');
    expect(err.message).toContain('windy_meadow.tmj');
  });

  it('map không có trong MAP_IDS → lỗi', () => {
    const err = registryError([
      ...realSources,
      { mapId: 'alpha', json: readJson('./__fixtures__/alpha.tmj') },
      { mapId: 'beta', json: readJson('./__fixtures__/beta.tmj') },
    ]);
    expect(err.issues.map((i) => `${i.code} ${i.mapId}`)).toEqual([
      'REGISTRY_MISMATCH alpha',
      'REGISTRY_MISMATCH beta',
    ]);
  });
});
