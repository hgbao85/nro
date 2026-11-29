// Texture key theo ASSETS.md mục 4.5 — trùng key của atlas thật về sau, nên thay art không phải đổi code
// (ARCHITECTURE.md mục 18). Thuần TS: không import Phaser, dùng được cả ở React (preview) lẫn Phaser.
import type { Appearance, DecorKind, Gender, Race } from '@dw/shared';
import { COLLISION_TILESET_NAME, DECOR_KINDS, GENDER_INDEX } from '@dw/shared';

/** 1 pixel art = 2 px thế giới (mục 4.1). */
export const ART_SCALE = 2;

export const ANIM_STATES = [
  'idle',
  'walk',
  'run',
  'jump',
  'fall', // GĐ1 (AnimId 0..4)
  'attack',
  'skill',
  'hurt',
  'die',
  'revive', // GĐ2+ (AnimId 5..9)
] as const; // chỉ số trong mảng = AnimId
export type AnimStateName = (typeof ANIM_STATES)[number];

/** Chủ đề map = thuộc tính `bgTheme` của file `.tmj`. */
export const MAP_THEMES = ['village', 'meadow'] as const;
export type MapTheme = (typeof MAP_THEMES)[number];

export type ThemeTilesetKey = `tiles_${MapTheme}`;
export type CollisionTilesetKey = typeof COLLISION_TILESET_NAME;
export type ParallaxLayer = 'far' | 'near';
export type ParallaxKey = `bg_${MapTheme}_${ParallaxLayer}`;
export type DecorKey = `decor_${DecorKind}`;
export const FX_PORTAL_KEY = 'fx_portal';
export type FxKey = typeof FX_PORTAL_KEY;

/** Mọi texture không phải nhân vật (tileset, nền, decor, hiệu ứng). */
export type MapTextureKey = ThemeTilesetKey | CollisionTilesetKey | ParallaxKey | DecorKey | FxKey;

export type RaceKeyPart = 'human' | 'spirit' | 'blood';
export type CharacterTextureKey = `char_${RaceKeyPart}_h${number}_c${number}_o${number}_g${0 | 1}`;
export type TextureKey = MapTextureKey | CharacterTextureKey;

const RACE_KEY_PART: Readonly<Record<Race, RaceKeyPart>> = { HUMAN: 'human', SPIRIT: 'spirit', BLOOD: 'blood' };

export function raceKeyPart(race: Race): RaceKeyPart {
  return RACE_KEY_PART[race];
}

export function themeTilesetKey(theme: MapTheme): ThemeTilesetKey {
  return `tiles_${theme}`;
}

export function parallaxKey(theme: MapTheme, layer: ParallaxLayer): ParallaxKey {
  return `bg_${theme}_${layer}`;
}

export function decorKey(kind: DecorKind): DecorKey {
  return `decor_${kind}`;
}

/** Toàn bộ key texture không phải nhân vật mà bộ sinh procedural GĐ1 tạo được. */
export const ALL_MAP_TEXTURE_KEYS: readonly MapTextureKey[] = [
  COLLISION_TILESET_NAME,
  ...MAP_THEMES.map(themeTilesetKey),
  ...MAP_THEMES.flatMap((t) => [parallaxKey(t, 'far'), parallaxKey(t, 'near')]),
  ...DECOR_KINDS.map(decorKey),
  FX_PORTAL_KEY,
];

export function isMapTextureKey(key: string): key is MapTextureKey {
  return (ALL_MAP_TEXTURE_KEYS as readonly string[]).includes(key);
}

/** `char_{race}_h{hairStyle}_c{hairColor}_o{outfitColor}_g{0|1}` — texture đã phối màu (D-40). */
export function characterTextureKey(race: Race, appearance: Appearance): CharacterTextureKey {
  const { hairStyle, hairColor, outfitColor, gender } = appearance;
  return `char_${RACE_KEY_PART[race]}_h${hairStyle}_c${hairColor}_o${outfitColor}_g${GENDER_INDEX[gender]}`;
}

/** Tên theo đoạn code mẫu ở ASSETS.md mục 4.4. */
export const charTextureKey = characterTextureKey;

export interface CharacterLayerKeys {
  readonly hairBack: string;
  readonly body: string;
  readonly hairFront: string;
}

/** Key 3 lớp ghép theo thứ tự mục 4.4: tóc sau → thân → tóc trước. */
export function charLayerKeys(race: Race, gender: Gender, hairStyle: number): CharacterLayerKeys {
  const r = RACE_KEY_PART[race];
  const g = GENDER_INDEX[gender];
  return {
    hairBack: `char_${r}_hair_${hairStyle}_back_g${g}`,
    body: `char_${r}_body_g${g}`,
    hairFront: `char_${r}_hair_${hairStyle}_front_g${g}`,
  };
}

/** Animation Phaser `{textureKey}_{state}`, ví dụ `char_blood_h1_c3_o0_g1_run`. */
export function charAnimKey(textureKey: string, state: AnimStateName): string {
  return `${textureKey}_${state}`;
}

/** Tên frame trong sheet `{state}_{i}`, ví dụ `run_0`. */
export function charFrameName(state: AnimStateName, index: number): string {
  return `${state}_${index}`;
}
