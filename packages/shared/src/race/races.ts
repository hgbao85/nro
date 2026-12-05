// Ba chủng tộc GĐ1: tên hiển thị, chỉ số gốc cấp 1 (MASTER_SPEC.md Phần 4.1, D-15) và bảng màu gốc
// (ASSETS.md mục 4.7, D-41, D-48). Đây là nguồn chuẩn: ASSETS.md được sửa theo file này khi lệch.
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
    skin: '#e9c9b8', // da sáng ấm; sắc độ tối ngả hồng, không cam (QA M2, D-48)
    eyes: '#5a3826', // nâu sẫm
    accents: {},
    hairColors: ['#23263a', '#7a4a2c', '#c8392b', '#2f4fb0'], // đen ánh lam, nâu hạt dẻ, đỏ son, lam đậm
    outfitColors: [
      { main: '#c0263a', trim: '#eeeff5' }, // đỏ thẫm + trắng (D-48)
      { main: '#3346a8', trim: '#eeeff5' }, // lam chàm + trắng (D-48)
      { main: '#5b8a3c', trim: '#2c2833' }, // xanh rêu + đen (D-48)
    ],
  },
};

const SPIRIT: RaceDefinition = {
  id: 'SPIRIT',
  displayName: 'Linh Tộc',
  baseStats: { hp: 180, ki: 280, atk: 16, def: 9, critBp: 200, dodgeBp: 400 },
  kiRegenBonusBp: 5000,
  palette: {
    skin: '#d2cbeb', // bạc oải hương
    eyes: '#1fb5a8', // ngọc lam
    accents: { rune: '#5fe3d2', crystal: '#bff4ff' },
    hairColors: ['#ecebf5', '#9b6ee0', '#44c9bd', '#3f4fb5'], // trắng bạc, tím, ngọc lam, lam đậm
    outfitColors: [
      { main: '#f1ecdf', trim: '#2fb5a5' }, // trắng ngà + ngọc lam (D-48)
      { main: '#b9a3e3', trim: '#c8cbd8' }, // tím nhạt + bạc (D-48)
      { main: '#2c3570', trim: '#2fb5a5' }, // lam đêm + ngọc lam (D-48)
    ],
  },
};

const BLOOD: RaceDefinition = {
  id: 'BLOOD',
  displayName: 'Huyết Tộc',
  baseStats: { hp: 170, ki: 180, atk: 26, def: 8, critBp: 500, dodgeBp: 200 },
  kiRegenBonusBp: 0,
  palette: {
    skin: '#7b746e', // xám tro
    eyes: '#ff3d3d', // đỏ tươi
    accents: { vein: '#d0253a', horn: '#cdbf9f' }, // vân đỏ, sừng/giáp xương màu xương
    hairColors: ['#2a2433', '#a01c2e', '#b4b6c2', '#e8e6ee'], // đen ánh tím, đỏ thẫm, bạc, trắng tro
    outfitColors: [
      { main: '#3b3746', trim: '#b3202e' }, // đen sắt + đỏ thẫm (D-48)
      { main: '#565b66', trim: '#b3202e' }, // xám thép + đỏ thẫm (D-48)
      { main: '#6e4a2c', trim: '#2c2833' }, // đồng sẫm + đen (D-48)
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
