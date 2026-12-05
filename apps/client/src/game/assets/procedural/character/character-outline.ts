// Viền chọn lọc của nhân vật (D-48, ASSETS.md mục 4.6): viền 1 pixel quanh bóng đen lấy màu theo vật liệu kề bên
// (da, tóc, áo, viền/đai, sừng), luôn tối hơn vật liệu đó nhưng không đen tuyền cạnh vùng sáng; chi tiết khác
// (mắt, giày, nét mày) dùng màu viền chung `OUTLINE_COLOR`. Tính trên màu khoá trước khi phối màu.
import type { Appearance, Race } from '@dw/shared';
import { RACES } from '@dw/shared';
import { outlineShade, rgb24 } from '../color';
import { KEY_COLORS, KEY_REGIONS, OUTLINE_COLOR, SHADE_NAMES } from '../key-colors';
import { regionBaseColors } from '../palette-swap';
import type { Rgba } from '../pixel-image';
import { raceFixedColors } from './paint-kit';

/** Hàm chọn màu viền theo màu (khoá hoặc cố định) của pixel kề. */
export function characterOutlinePicker(race: Race, appearance: Appearance): (neighbour: Rgba) => Rgba {
  const base = regionBaseColors(race, appearance);
  const table = new Map<number, Rgba>();
  for (const region of KEY_REGIONS) {
    const out = outlineShade(base[region]);
    for (const shade of SHADE_NAMES) table.set(rgb24(KEY_COLORS[region][shade]), out);
  }
  const hornHex = RACES[race].palette.accents.horn;
  const horn = raceFixedColors(race).horn;
  if (hornHex !== undefined && horn !== undefined) {
    const out = outlineShade(hornHex);
    for (const c of [horn.light, horn.base, horn.dark]) table.set(rgb24(c), out);
  }
  return (neighbour) => table.get(rgb24(neighbour)) ?? OUTLINE_COLOR;
}
