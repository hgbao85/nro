// Nhiễu 1 chiều tuần hoàn (value noise + smoothstep) để vẽ đường chân núi/đồi lặp ngang liền mạch:
// f(x) = f(x + period). Chỉ dùng phép tính số học cơ bản (tất định).
import type { Rng } from '../prng';
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';

export interface NoiseOctave {
  readonly cells: number; // số điểm lưới trong một chu kỳ (chu kỳ phải chia hết cho cells)
  readonly amp: number;
}

export type Profile = (x: number) => number;

function octave(rng: Rng, period: number, cells: number): Profile {
  const values = Array.from({ length: cells }, () => rng());
  const cellW = period / cells;
  return (x) => {
    const px = ((x % period) + period) % period;
    const f = px / cellW;
    const i = Math.floor(f);
    const t = f - i;
    const a = values[i % cells] ?? 0;
    const b = values[(i + 1) % cells] ?? 0;
    return a + (b - a) * (t * t * (3 - 2 * t));
  };
}

/** Tổng các quãng, chuẩn hoá về 0..1. */
export function periodicProfile(rng: Rng, period: number, octaves: readonly NoiseOctave[]): Profile {
  const parts = octaves.map((o) => ({ fn: octave(rng, period, o.cells), amp: o.amp }));
  const total = octaves.reduce((sum, o) => sum + o.amp, 0);
  return (x) => parts.reduce((sum, p) => sum + p.fn(x) * p.amp, 0) / total;
}

/** Hàng y trên cùng của dải tại cột x: `top + profile(x) × range`, làm tròn. */
export function profileRow(profile: Profile, x: number, top: number, range: number): number {
  return Math.round(top + profile(x) * range);
}

/** Ghi pixel với x quấn vòng theo chiều rộng ảnh (giữ mép trái khớp mép phải). */
export function setWrapped(img: PixelImage, x: number, y: number, color: Rgba): void {
  setPixel(img, ((x % img.width) + img.width) % img.width, y, color);
}
