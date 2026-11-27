// Validator với fixture lỗi trong __fixtures__ (P1-11): mỗi fixture là bản sửa hỏng một chỗ của alpha.tmj,
// được nạp cùng beta.tmj hợp lệ; lỗi phải có đúng mã, tên map và tên object/layer/property.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { MapIssueCode } from './map-issues';
import { MapValidationError } from './map-issues';
import { loadMapSet, validateMapSources } from './validate-map';

function fixture(name: string): unknown {
  const path = fileURLToPath(new URL(`./__fixtures__/${name}.tmj`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function validateWithAlpha(alphaFixture: string) {
  return validateMapSources([
    { mapId: 'alpha', json: fixture(alphaFixture) },
    { mapId: 'beta', json: fixture('beta') },
  ]);
}

interface InvalidCase {
  readonly file: string;
  readonly code: MapIssueCode;
  /** Đối tượng phải được nêu tên trong thông điệp. */
  readonly target: string;
  /** Một đoạn chi tiết phải có trong thông điệp. */
  readonly detail: string;
}

const INVALID: readonly InvalidCase[] = [
  {
    file: 'no-default-spawn',
    code: 'SPAWN_DEFAULT_MISSING',
    target: 'layer "spawns"',
    detail: 'thiếu spawn "default"',
  },
  { file: 'duplicate-spawn', code: 'OBJECT_LABEL', target: 'spawn "default"', detail: 'trùng tên' },
  { file: 'portal-unknown-map', code: 'PORTAL_TARGET_MAP', target: 'portal "to_beta"', detail: 'targetMap "gamma"' },
  {
    file: 'portal-unknown-spawn',
    code: 'PORTAL_TARGET_SPAWN',
    target: 'portal "to_beta"',
    detail: 'targetSpawn "nowhere" không có trong map "beta"',
  },
  { file: 'portal-min-level', code: 'PROPERTY_VALUE', target: 'portal "to_beta" property "minLevel"', detail: '≥ 1' },
  { file: 'portal-out-of-bounds', code: 'OBJECT_OUT_OF_BOUNDS', target: 'portal "to_beta"', detail: 'nằm ngoài map' },
  { file: 'spawn-in-solid', code: 'SPAWN_IN_SOLID', target: 'spawn "default"', detail: 'tile rắn' },
  { file: 'spawn-in-air', code: 'SPAWN_NOT_ON_GROUND', target: 'spawn "default"', detail: 'mặt trên' },
  { file: 'spawn-on-portal', code: 'SPAWN_ON_PORTAL', target: 'spawn "from_beta"', detail: 'portal "to_beta"' },
  { file: 'layer-size-mismatch', code: 'LAYER_SIZE_MISMATCH', target: 'layer "ground"', detail: 'không khớp map 10×6' },
  { file: 'missing-music', code: 'PROPERTY_MISSING', target: 'property "music"', detail: 'kiểu string' },
  {
    file: 'parallax-scroll-factor',
    code: 'PROPERTY_TYPE',
    target: 'property "parallaxFar"',
    detail: 'phải có kiểu string, đang là float',
  },
  { file: 'missing-zones-layer', code: 'LAYER_MISSING', target: 'layer "zones"', detail: 'thiếu layer' },
  { file: 'tileset-order', code: 'TILESET_INVALID', target: 'tileset "tiles_village"', detail: 'vị trí 0' },
  { file: 'external-tileset', code: 'TILESET_INVALID', target: 'tileset "tiles_village.tsj"', detail: 'phải nhúng' },
  { file: 'zone-bad-type', code: 'PROPERTY_VALUE', target: 'zone "alpha_safe" property "type"', detail: '"arena"' },
  { file: 'ground-mismatch', code: 'GROUND_MISMATCH', target: 'layer "ground"', detail: 'cột 0, hàng 0' },
  { file: 'collision-bad-tile', code: 'TILE_INVALID', target: 'layer "collision"', detail: 'gid 5' },
  { file: 'encoded-layer', code: 'LAYER_TYPE', target: 'layer "collision"', detail: 'không mã hoá' },
];

describe('validateMapSources với fixture', () => {
  it('cặp fixture hợp lệ alpha + beta không có lỗi', () => {
    const { maps, issues } = validateWithAlpha('alpha');
    expect(issues).toEqual([]);
    expect([...maps.keys()]).toEqual(['alpha', 'beta']);
  });

  it('có ít nhất 6 fixture lỗi', () => {
    expect(INVALID.length).toBeGreaterThanOrEqual(6);
  });

  it.each(INVALID)('$file → $code', ({ file, code, target, detail }) => {
    const { issues } = validateWithAlpha(file);
    const found = issues.find((i) => i.code === code && i.target === target);
    expect(found, JSON.stringify(issues, null, 2)).toBeDefined();
    expect(found?.mapId).toBe('alpha');
    expect(found?.message).toContain('[alpha]');
    expect(found?.message).toContain(target);
    expect(found?.message).toContain(detail);
    // Fixture chỉ hỏng ở alpha: beta không bị báo lỗi dây chuyền.
    expect(issues.filter((i) => i.mapId !== 'alpha')).toEqual([]);
  });

  it('loadMapSet ném MapValidationError liệt kê mọi lỗi', () => {
    const sources = [
      { mapId: 'alpha', json: fixture('spawn-in-solid') },
      { mapId: 'beta', json: fixture('beta') },
    ];
    expect(() => loadMapSet(sources)).toThrow(MapValidationError);
    try {
      loadMapSet(sources);
    } catch (err) {
      expect(err).toBeInstanceOf(MapValidationError);
      if (!(err instanceof MapValidationError)) return;
      expect(err.issues.map((i) => i.code)).toContain('SPAWN_IN_SOLID');
      expect(err.message).toContain('[alpha] spawn "default"');
    }
  });

  it('báo portal trỏ map chưa nạp khi chỉ có một map', () => {
    const { issues } = validateMapSources([{ mapId: 'alpha', json: fixture('alpha') }]);
    expect(issues.map((i) => `${i.code} ${i.target}`)).toEqual(['PORTAL_TARGET_MAP portal "to_beta"']);
  });

  it('không báo targetSpawn khi map đích parse lỗi (lỗi đã nằm ở map đích)', () => {
    const { issues } = validateMapSources([
      { mapId: 'alpha', json: fixture('alpha') },
      { mapId: 'beta', json: fixture('missing-music') },
    ]);
    expect(issues.map((i) => i.code)).toEqual(['PROPERTY_MISSING']);
    expect(issues[0]?.mapId).toBe('beta');
  });

  it('báo mapId nạp trùng', () => {
    const json = fixture('alpha');
    const { issues } = validateMapSources([
      { mapId: 'alpha', json },
      { mapId: 'alpha', json },
      { mapId: 'beta', json: fixture('beta') },
    ]);
    expect(issues.map((i) => i.code)).toEqual(['REGISTRY_MISMATCH']);
  });
});
