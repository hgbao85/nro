// Phối màu lúc chạy (ASSETS.md mục 4.4): thay đúng từng màu khoá bằng sắc độ của bảng màu tộc trong races.ts.
import type { Appearance, Race } from '@dw/shared';
import { hairColorHex, outfitPalette, RACES } from '@dw/shared';
import { characterShades, rgb24, type Shades } from './color';
import { KEY_COLORS, KEY_REGIONS, SHADE_NAMES, type KeyRegion } from './key-colors';
import type { PixelImage, Rgba } from './pixel-image';

/** RGB 24 bit của màu khoá → RGB 24 bit của màu thay. */
export type SwapTable = ReadonlyMap<number, number>;

export type SwapAppearance = Pick<Appearance, 'hairColor' | 'outfitColor'>;

/** Màu gốc (#rrggbb) của từng vùng khoá cho một bộ ngoại hình. */
export function regionBaseColors(race: Race, appearance: SwapAppearance): Readonly<Record<KeyRegion, string>> {
  const outfit = outfitPalette(race, appearance.outfitColor);
  return {
    skin: RACES[race].palette.skin,
    hair: hairColorHex(race, appearance.hairColor),
    outfit: outfit.main,
    trim: outfit.trim,
  };
}

export function regionShades(race: Race, appearance: SwapAppearance): Readonly<Record<KeyRegion, Shades>> {
  const base = regionBaseColors(race, appearance);
  return {
    skin: characterShades(base.skin),
    hair: characterShades(base.hair),
    outfit: characterShades(base.outfit),
    trim: characterShades(base.trim),
  };
}

export function buildSwapTable(race: Race, appearance: SwapAppearance): SwapTable {
  const shades = regionShades(race, appearance);
  const table = new Map<number, number>();
  for (const region of KEY_REGIONS) {
    for (const shade of SHADE_NAMES) table.set(rgb24(KEY_COLORS[region][shade]), rgb24(shades[region][shade]));
  }
  return table;
}

/** Thay màu tại chỗ: pixel có alpha > 0 và RGB trùng màu khoá → màu thay, giữ nguyên alpha. */
export function applySwap(img: PixelImage, table: SwapTable): void {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const key = ((d[i] ?? 0) << 16) | ((d[i + 1] ?? 0) << 8) | (d[i + 2] ?? 0);
    const next = table.get(key);
    if (next === undefined) continue;
    d[i] = (next >> 16) & 0xff;
    d[i + 1] = (next >> 8) & 0xff;
    d[i + 2] = next & 0xff;
  }
}

/** Màu thay (alpha 255) của một màu khoá, `undefined` nếu không phải màu khoá. */
export function swappedColor(table: SwapTable, key: Rgba): Rgba | undefined {
  const next = table.get(rgb24(key));
  return next === undefined ? undefined : (next * 256 + 255) >>> 0;
}
