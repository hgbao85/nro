// Ba chủng tộc GĐ1: tên hiển thị, chỉ số gốc cấp 1 (MASTER_SPEC.md Phần 4.1, D-15) và bảng màu gốc
// (ASSETS.md mục 4.7, D-41). Đây là nguồn chuẩn: ASSETS.md được sửa theo file này khi lệch.
import type { Race } from '../protocol/payloads';
import { HAIR_COLOR_COUNT, OUTFIT_COLOR_COUNT, RACE_IDS } from './appearance-options';

/** Chỉ số gốc cấp 1. Tỉ lệ là basis point (100 = 1 %, DATABASE.md mục 1.2). */
export interface RaceBaseStats {
  hp: number;
  ki: number;
  atk: number;
  def: number;
  critBp: number;
  dodgeBp: number;
}

/** Màu trang phục: màu chính và màu đai/viền (#rrggbb, màu gốc; sắc độ sáng/tối tính theo ASSETS.md mục 4.6). */
export interface OutfitPalette {
  main: string;
  trim: string;
}

export type RaceAccent = 'rune' | 'crystal' | 'vein' | 'horn';

export interface RacePalette {
  skin: string; // GĐ1 mỗi tộc một tông da mặc định (A-23)
  eyes: string;
  accents: Readonly<Partial<Record<RaceAccent, string>>>; // màu cố định khác của tộc
  hairColors: readonly string[]; // đúng HAIR_COLOR_COUNT màu, chỉ số = appearance.hairColor
  outfitColors: readonly OutfitPalette[]; // đúng OUTFIT_COLOR_COUNT bộ, chỉ số = appearance.outfitColor
}

export interface RaceDefinition {
  id: Race;
  displayName: string;
  baseStats: Readonly<RaceBaseStats>;
  kiRegenBonusBp: number; // Linh Tộc +50 % tốc độ hồi KI (logic hồi phục từ GĐ2)
  palette: Readonly<RacePalette>;
}

const HUMAN: RaceDefinition = {
  id: 'HUMAN',
  displayName: 'Nhân Tộc',
  baseStats: { hp: 200, ki: 200, atk: 20, def: 10, critBp: 300, dodgeBp: 300 },
  kiRegenBonusBp: 0,
  palette: {
    skin: '#d9a57a', // nâu ấm
    eyes: '#2e2a33', // nâu đen
    accents: {},
    hairColors: ['#2e2a33', '#6b4529', '#8e4a2e', '#7d6a5a'], // đen than, nâu hạt dẻ, nâu đỏ, nâu khói
    outfitColors: [
      { main: '#3f6db0', trim: '#7a5233' }, // xanh lam + đai nâu da (D-41)
      { main: '#3f7a4a', trim: '#d8c6a0' }, // xanh rêu + đai be (D-41)
      { main: '#2f4a7a', trim: '#7a5233' }, // lam chàm + đai nâu da
    ],
  },
};

const SPIRIT: RaceDefinition = {
  id: 'SPIRIT',
  displayName: 'Linh Tộc',
  baseStats: { hp: 180, ki: 280, atk: 16, def: 9, critBp: 200, dodgeBp: 400 },
  kiRegenBonusBp: 5000,
  palette: {
    skin: '#d6d0ea', // bạc oải hương
    eyes: '#2f8f8a', // ngọc lam đậm
    accents: { rune: '#5fe3d2', crystal: '#bff4ff' },
    hairColors: ['#e6e3f0', '#b7a2e0', '#8fd3cc', '#4c5490'], // trắng bạc, tím nhạt, ngọc lam nhạt, lam đêm
    outfitColors: [
      { main: '#eeeaf5', trim: '#3fb8aa' }, // trắng ngà + viền ngọc lam
      { main: '#3fa9a0', trim: '#eeeaf5' }, // ngọc lam + viền trắng ngà
      { main: '#a796d6', trim: '#c9cbd6' }, // tím nhạt + viền bạc
    ],
  },
};

const BLOOD: RaceDefinition = {
  id: 'BLOOD',
  displayName: 'Huyết Tộc',
  baseStats: { hp: 170, ki: 180, atk: 26, def: 8, critBp: 500, dodgeBp: 200 },
  kiRegenBonusBp: 0,
  palette: {
    skin: '#6f6862', // xám tro
    eyes: '#ff3d3d', // đỏ tươi
    accents: { vein: '#b3202a', horn: '#8c7f6d' },
    hairColors: ['#2b2733', '#6e1620', '#8e8e96', '#6a3a24'], // đen ánh tím, đỏ thẫm, xám bạc, nâu đồng
    outfitColors: [
      { main: '#302c35', trim: '#8a1c22' }, // đen sắt + viền đỏ thẫm
      { main: '#4b4e57', trim: '#8a1c22' }, // xám thép + viền đỏ thẫm
      { main: '#5b3b2b', trim: '#a1262b' }, // đồng sẫm + viền đỏ sẫm
    ],
  },
};

export const RACES: Readonly<Record<Race, RaceDefinition>> = { HUMAN, SPIRIT, BLOOD };

/** Danh sách theo thứ tự hiển thị ở màn tạo nhân vật. */
export const RACE_LIST: readonly RaceDefinition[] = RACE_IDS.map((id) => RACES[id]);

export const getRace = (id: Race): RaceDefinition => RACES[id];

export function hairColorHex(race: Race, hairColor: number): string {
  const hex = RACES[race].palette.hairColors[hairColor];
  if (hex === undefined) throw new RangeError(`hairColor ngoài 0..${HAIR_COLOR_COUNT - 1}: ${hairColor}`);
  return hex;
}

export function outfitPalette(race: Race, outfitColor: number): OutfitPalette {
  const p = RACES[race].palette.outfitColors[outfitColor];
  if (p === undefined) throw new RangeError(`outfitColor ngoài 0..${OUTFIT_COLOR_COUNT - 1}: ${outfitColor}`);
  return p;
}
