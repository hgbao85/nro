// Công cụ vẽ dùng chung cho lớp thân. Vùng biến đổi theo ngoại hình vẽ bằng màu khoá; chi tiết cố định của tộc
// (mống mắt, rune, pha lê, vân, sừng) lấy màu từ races.ts; nét mày/mi và điểm sáng mắt là hằng màu có tên.
import type { Race } from '@dw/shared';
import { RACES } from '@dw/shared';
import { characterShades, hexToRgba, type Shades } from '../color';
import { KEY_COLORS, OUTLINE_COLOR } from '../key-colors';
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import type { Rig, Span } from './rig';

export const SKIN = KEY_COLORS.skin;
export const HAIR = KEY_COLORS.hair;
export const OUTFIT = KEY_COLORS.outfit;
export const TRIM = KEY_COLORS.trim;

/** Nét mày, viền mi, miệng: cùng màu viền tối (D-48: mày đậm). */
export const LINE_COLOR: Rgba = OUTLINE_COLOR;
/** Điểm sáng trong mắt anime (1 pixel mỗi mắt). */
export const EYE_HIGHLIGHT: Rgba = hexToRgba('#ffffff');

/** Màu cố định của tộc (không đổi theo ngoại hình). */
export interface RaceFixedColors {
  readonly eyes: Rgba;
  readonly rune: Rgba | undefined;
  readonly crystal: Rgba | undefined;
  readonly vein: Rgba | undefined;
  readonly horn: Shades | undefined;
}

export function raceFixedColors(race: Race): RaceFixedColors {
  const p = RACES[race].palette;
  const opt = (hex: string | undefined): Rgba | undefined => (hex === undefined ? undefined : hexToRgba(hex));
  return {
    eyes: hexToRgba(p.eyes),
    rune: opt(p.accents.rune),
    crystal: opt(p.accents.crystal),
    vein: opt(p.accents.vein),
    horn: p.accents.horn === undefined ? undefined : characterShades(p.accents.horn),
  };
}

export type TorsoColor = (x: number, y: number, span: Span, row: number) => Rgba | undefined;

export function paintTorso(img: PixelImage, rig: Rig, color: TorsoColor): void {
  for (let y = rig.torsoTop; y <= rig.hipY; y++) {
    const span = rig.torsoSpan(y);
    if (span === undefined) continue;
    for (let x = span.x0; x <= span.x1; x++) {
      const c = color(x, y, span, y - rig.torsoTop);
      if (c !== undefined) setPixel(img, x, y, c);
    }
  }
}

/** Cel-shading 2 tông + 1 điểm sáng của thân áo: 1–2 cột phải tối, 2 pixel vai trái sáng (nguồn sáng trên-trái). */
export const celTorso =
  (s: Shades): TorsoColor =>
  (x, _y, span, row) => {
    if (row === 0 && x <= span.x0 + 1) return s.light;
    if (x >= span.x1 - (span.x1 - span.x0 >= 7 ? 1 : 0)) return s.dark;
    return s.base;
  };
