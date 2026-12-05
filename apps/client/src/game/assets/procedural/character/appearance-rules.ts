// Quy tắc nguyên bản cho ngoại hình preset (LEGAL.md mục 4; D-41, D-47, D-48), viết thành dữ liệu có tên để unit
// test quét mọi tổ hợp tộc × giới tính × kiểu tóc × màu tóc × màu trang phục:
//   (a) tóc vàng/hoàng kim chỉ được ở kiểu buộc hoặc rủ, không bao giờ ở kiểu nhọn/dựng;
//   (b) không có tóc đen nhiều chỏm nhọn toả đều mọi hướng;
//   (c) không có tóc dựng thẳng như ngọn lửa;
//   D-41/D-47: không võ phục cam phối đai/viền/chi tiết xanh lam ở mọi tộc; Nhân Tộc không có màu cam.
import type { Race } from '@dw/shared';
import { hairColorHex, outfitPalette, RACES } from '@dw/shared';
import { characterShades, hexToRgb, rgbToHsl, unpackRgba, type Rgb } from '../color';

/** Dáng chính của kiểu tóc. */
export type HairForm = 'spiky' | 'messy' | 'tied' | 'hanging';

export interface HairTraits {
  readonly form: HairForm;
  /** Có chỏm nhọn/xù nhô quá 1 hàng trên đỉnh đầu (kiểu "nhọn/dựng" của LEGAL.md mục 4). */
  readonly spikedUp: boolean;
  /** Chỏm nhọn toả đều ra mọi hướng quanh đầu. */
  readonly radialSpikes: boolean;
  /** Tóc dựng thẳng đứng như ngọn lửa. */
  readonly flameUpright: boolean;
}

const SPIKY_SWEPT_BACK: HairTraits = { form: 'spiky', spikedUp: true, radialSpikes: false, flameUpright: false };
const MESSY_TUFTS: HairTraits = { form: 'messy', spikedUp: true, radialSpikes: false, flameUpright: false };
const TIED: HairTraits = { form: 'tied', spikedUp: false, radialSpikes: false, flameUpright: false };
const HANGING: HairTraits = { form: 'hanging', spikedUp: false, radialSpikes: false, flameUpright: false };

/** Đặc điểm của 4 kiểu tóc (`hairStyle` 0..3) mỗi tộc; khớp hair-human.ts, hair-spirit.ts, hair-blood.ts. */
export const HAIR_TRAITS: Readonly<Record<Race, readonly HairTraits[]>> = {
  HUMAN: [SPIKY_SWEPT_BACK, MESSY_TUFTS, TIED, TIED], // nhọn vuốt ngược, xù + khăn, đuôi ngựa cao, dài buộc thấp
  SPIRIT: [HANGING, TIED, TIED, SPIKY_SWEPT_BACK], // dài thẳng, đuôi ngựa cao, tết một bên, mái nhọn vuốt ngược
  BLOOD: [SPIKY_SWEPT_BACK, HANGING, TIED, TIED], // ngắn nhọn vuốt ngược, dài vuốt ngược, đuôi thấp, tết hai bên
};

export function hairTraits(race: Race, hairStyle: number): HairTraits {
  const t = HAIR_TRAITS[race][hairStyle];
  if (t === undefined) throw new RangeError(`hairStyle ngoài phạm vi: ${hairStyle}`);
  return t;
}

const tones = (hex: string): Rgb[] => {
  const s = characterShades(hex);
  return [s.light, s.base, s.dark].map((c) => unpackRgba(c));
};

/** Vàng/hoàng kim: hue 33–70°, S ≥ 30, L 25–92 (xét cả 3 sắc độ đã tô). */
export function isYellowGold(hex: string): boolean {
  return tones(hex).some((rgb) => {
    const { h, s, l } = rgbToHsl(rgb);
    return h >= 33 && h <= 70 && s >= 30 && l >= 25 && l <= 92;
  });
}

/** Đen: màu gốc có L ≤ 22 (đen than, đen ánh lam/tím đều tính là đen). */
export function isBlackHair(hex: string): boolean {
  return rgbToHsl(hexToRgb(hex)).l <= 22;
}

/** Cam: hue 15–45°, đủ bão hoà và sáng (nâu đất/nâu da sẫm không tính là cam). */
export function isOrange(rgb: Rgb): boolean {
  const { h, s, l } = rgbToHsl(rgb);
  return h >= 15 && h <= 45 && s >= 50 && l >= 30 && l <= 80;
}

/** Xanh lam: hue 190–250°, có bão hoà. */
export function isBlue(rgb: Rgb): boolean {
  const { h, s } = rgbToHsl(rgb);
  return h >= 190 && h <= 250 && s >= 25;
}

export const anyTone = (hex: string, test: (rgb: Rgb) => boolean): boolean => tones(hex).some(test);

/** Các điều cấm về tóc (D-48 a, b, c) mà một kiểu tóc tô màu `hex` vi phạm; rỗng = hợp lệ. */
export function hairComboViolations(t: HairTraits, hex: string): string[] {
  const out: string[] = [];
  const tiedOrHanging = t.form === 'tied' || t.form === 'hanging';
  if (isYellowGold(hex) && (t.spikedUp || !tiedOrHanging)) out.push('D-48a');
  if (isBlackHair(hex) && t.radialSpikes) out.push('D-48b');
  if (t.flameUpright) out.push('D-48c');
  return out;
}

/** Vi phạm D-48 của tổ hợp preset (tộc, kiểu tóc, màu tóc). */
export function hairViolations(race: Race, hairStyle: number, hairColor: number): string[] {
  return hairComboViolations(hairTraits(race, hairStyle), hairColorHex(race, hairColor));
}

/** Vi phạm D-41/D-47 của bộ trang phục `outfitColor` của tộc; rỗng = hợp lệ. */
export function outfitViolations(race: Race, outfitColor: number): string[] {
  const { main, trim } = outfitPalette(race, outfitColor);
  const accents = Object.values(RACES[race].palette.accents).filter((v): v is string => v !== undefined);
  const out: string[] = [];
  if (anyTone(main, isOrange) && [trim, ...accents].some((hex) => anyTone(hex, isBlue))) out.push('D-47');
  if (race === 'HUMAN' && (anyTone(main, isOrange) || anyTone(trim, isOrange))) out.push('D-41');
  return out;
}
