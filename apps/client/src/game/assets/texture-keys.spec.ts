// Texture key theo ASSETS.md mục 4.5 (D-40: hậu tố _g0/_g1).
import {
  AnimId,
  COLLISION_TILESET_NAME,
  DECOR_KINDS,
  GENDERS,
  HAIR_COLOR_COUNT,
  HAIR_STYLE_COUNT,
  OUTFIT_COLOR_COUNT,
  parallaxFarKey,
  parallaxNearKey,
  RACE_IDS,
  themeTilesetName,
  type Appearance,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  ALL_MAP_TEXTURE_KEYS,
  ANIM_STATES,
  charAnimKey,
  characterTextureKey,
  charFrameName,
  charLayerKeys,
  charTextureKey,
  MAP_THEMES,
  parallaxKey,
  themeTilesetKey,
} from './texture-keys';

function allAppearances(): Appearance[] {
  const out: Appearance[] = [];
  for (const gender of GENDERS) {
    for (let hairStyle = 0; hairStyle < HAIR_STYLE_COUNT; hairStyle++) {
      for (let hairColor = 0; hairColor < HAIR_COLOR_COUNT; hairColor++) {
        for (let outfitColor = 0; outfitColor < OUTFIT_COLOR_COUNT; outfitColor++) {
          out.push({ gender, hairStyle, hairColor, outfitColor });
        }
      }
    }
  }
  return out;
}

describe('texture key nhân vật', () => {
  it('đúng ví dụ ở bảng mục 4.5', () => {
    const app: Appearance = { gender: 'FEMALE', hairStyle: 1, hairColor: 3, outfitColor: 0 };
    expect(characterTextureKey('BLOOD', app)).toBe('char_blood_h1_c3_o0_g1');
    expect(charTextureKey('BLOOD', app)).toBe('char_blood_h1_c3_o0_g1');
    expect(charLayerKeys('SPIRIT', 'FEMALE', 0).body).toBe('char_spirit_body_g1');
    expect(charLayerKeys('HUMAN', 'MALE', 2).hairFront).toBe('char_human_hair_2_front_g0');
    expect(charLayerKeys('HUMAN', 'MALE', 2).hairBack).toBe('char_human_hair_2_back_g0');
    expect(charAnimKey('char_blood_h1_c3_o0_g1', 'run')).toBe('char_blood_h1_c3_o0_g1_run');
    expect(charFrameName('run', 5)).toBe('run_5');
  });

  it('288 tổ hợp phối màu, key duy nhất, hậu tố _g0 (nam) / _g1 (nữ)', () => {
    const keys = RACE_IDS.flatMap((race) =>
      allAppearances().map((a) => ({ key: characterTextureKey(race, a), gender: a.gender })),
    );
    expect(keys).toHaveLength(288);
    expect(new Set(keys.map((k) => k.key)).size).toBe(288);
    for (const { key, gender } of keys) {
      expect(key).toMatch(/^char_(human|spirit|blood)_h[0-3]_c[0-3]_o[0-2]_g[01]$/);
      expect(key.endsWith(gender === 'MALE' ? '_g0' : '_g1')).toBe(true);
    }
  });

  it('tối đa 54 lớp: 3 tộc × 2 dáng × (1 thân + 4 kiểu tóc × 2 phần)', () => {
    const layers = new Set<string>();
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        for (let h = 0; h < HAIR_STYLE_COUNT; h++)
          Object.values(charLayerKeys(race, gender, h)).forEach((k) => layers.add(k));
      }
    }
    expect(layers.size).toBe(54);
    for (const key of layers) expect(key).toMatch(/_g[01]$/);
  });

  it('chỉ số trong ANIM_STATES trùng AnimId', () => {
    ANIM_STATES.forEach((state, i) => {
      expect(AnimId[state.toUpperCase() as keyof typeof AnimId]).toBe(i);
    });
  });
});

describe('texture key map', () => {
  it('trùng quy ước của @dw/shared (tên tileset trong .tmj, thuộc tính parallax)', () => {
    for (const theme of MAP_THEMES) {
      expect(themeTilesetKey(theme)).toBe(themeTilesetName(theme));
      expect(parallaxKey(theme, 'far')).toBe(parallaxFarKey(theme));
      expect(parallaxKey(theme, 'near')).toBe(parallaxNearKey(theme));
    }
  });

  it('đủ 12 key GĐ1, chữ thường snake_case, không trùng', () => {
    expect(new Set(ALL_MAP_TEXTURE_KEYS).size).toBe(ALL_MAP_TEXTURE_KEYS.length);
    expect(ALL_MAP_TEXTURE_KEYS).toHaveLength(12);
    expect(ALL_MAP_TEXTURE_KEYS).toContain(COLLISION_TILESET_NAME);
    for (const kind of DECOR_KINDS) expect(ALL_MAP_TEXTURE_KEYS).toContain(`decor_${kind}`);
    for (const key of ALL_MAP_TEXTURE_KEYS) expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
  });
});
