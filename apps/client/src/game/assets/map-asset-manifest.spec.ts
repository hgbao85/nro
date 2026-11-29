// Manifest texture theo map (ASSETS.md mục 4.12, ROADMAP P1-39): mọi key của 2 map đều được bộ sinh tạo ra.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import windyMeadowRaw from '@dw/shared/content/maps/windy_meadow.tmj?raw';
import { MAP_IDS, parseTiledMap, type MapId } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MAP_ASSET_MANIFEST, sharedMapTextures } from './map-asset-manifest';
import { generateMapTexture, sharedCharacterFactory } from './procedural';
import { ALL_MAP_TEXTURE_KEYS, type MapTextureKey } from './texture-keys';

const RAW: Readonly<Record<MapId, string>> = { dawn_village: dawnVillageRaw, windy_meadow: windyMeadowRaw };

/** Kích thước texture (px) theo ASSETS.md mục 4.8–4.10. */
const EXPECTED_SIZE: Readonly<Record<MapTextureKey, readonly [number, number]>> = {
  tiles_collision: [68, 34],
  tiles_village: [272, 68],
  tiles_meadow: [272, 68],
  bg_village_far: [384, 320],
  bg_village_near: [384, 160],
  bg_meadow_far: [384, 320],
  bg_meadow_near: [384, 160],
  decor_tree: [48, 64],
  decor_house: [96, 80],
  decor_sign: [16, 24],
  decor_rock: [24, 16],
  fx_portal: [6 * 32 + 5 * 2, 48],
};

function parsed(mapId: MapId) {
  const result = parseTiledMap(mapId, JSON.parse(RAW[mapId]) as unknown);
  if (!result.ok) throw new Error(`map ${mapId} lỗi: ${JSON.stringify(result.issues)}`);
  return result.map;
}

describe('map-asset-manifest', () => {
  it('đúng bảng ngân sách mục 4.12', () => {
    expect([...MAP_ASSET_MANIFEST.dawn_village.textures].sort()).toEqual(
      [
        'bg_village_far',
        'bg_village_near',
        'decor_house',
        'decor_sign',
        'decor_tree',
        'fx_portal',
        'tiles_village',
      ].sort(),
    );
    expect([...MAP_ASSET_MANIFEST.windy_meadow.textures].sort()).toEqual(
      ['bg_meadow_far', 'bg_meadow_near', 'decor_rock', 'decor_tree', 'fx_portal', 'tiles_meadow'].sort(),
    );
    expect(sharedMapTextures('dawn_village', 'windy_meadow').sort()).toEqual(['decor_tree', 'fx_portal']);
  });

  it.each(MAP_IDS)('khớp nội dung %s.tmj (bgTheme, parallax, decor, portal)', (mapId) => {
    const map = parsed(mapId);
    const textures: readonly string[] = MAP_ASSET_MANIFEST[mapId].textures;
    expect(textures).toContain(`tiles_${map.properties.bgTheme}`);
    expect(textures).toContain(map.properties.parallaxFar);
    expect(textures).toContain(map.properties.parallaxNear);
    for (const d of map.decor) expect(textures).toContain(`decor_${d.kind}`);
    if (map.portals.length > 0) expect(textures).toContain('fx_portal');
    const decorInMap = new Set(map.decor.map((d) => `decor_${d.kind}`));
    for (const key of textures.filter((k) => k.startsWith('decor_'))) expect(decorInMap.has(key)).toBe(true);
  });

  it.each(MAP_IDS)('tilemapUrl của %s trỏ tới file .tmj', (mapId) => {
    expect(MAP_ASSET_MANIFEST[mapId].tilemapUrl).toMatch(new RegExp(`${mapId}\\.tmj`));
  });

  it('mọi key trong manifest của 2 map đều được bộ sinh tạo đúng kích thước', () => {
    const keys = new Set(MAP_IDS.flatMap((id) => MAP_ASSET_MANIFEST[id].textures));
    for (const key of keys) {
      const { image } = generateMapTexture(key);
      expect([image.width, image.height], key).toEqual(EXPECTED_SIZE[key]);
      expect(image.data.length).toBe(image.width * image.height * 4);
    }
  });

  it('bộ sinh tạo được mọi key texture map GĐ1, kể cả tiles_collision', () => {
    for (const key of ALL_MAP_TEXTURE_KEYS) {
      const { image } = generateMapTexture(key);
      expect([image.width, image.height], key).toEqual(EXPECTED_SIZE[key]);
    }
  });

  it.each(MAP_IDS)('texture của %s (không tính nhân vật) ≤ 2 MB RGBA', (mapId) => {
    const bytes = MAP_ASSET_MANIFEST[mapId].textures.reduce((sum, key) => {
      const [w, h] = EXPECTED_SIZE[key];
      return sum + w * h * 4;
    }, 0);
    expect(bytes).toBeLessThanOrEqual(2 * 1024 * 1024);
  });

  it('manifest không chứa texture nhân vật; sinh texture map không sinh lớp nhân vật nào (D-40)', () => {
    for (const id of MAP_IDS) {
      for (const key of MAP_ASSET_MANIFEST[id].textures) expect(key.startsWith('char_')).toBe(false);
      for (const key of MAP_ASSET_MANIFEST[id].textures) generateMapTexture(key);
    }
    expect(sharedCharacterFactory.generatedLayerKeys()).toEqual([]);
  });
});
