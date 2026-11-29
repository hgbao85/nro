// Ràng buộc thiết kế (MASTER_SPEC.md Phần 4.2, ASSETS.md mục 4.2/4.6/4.7, D-40, D-41, D-47, LEGAL.md mục 4).
import { GENDERS, HAIR_STYLE_COUNT, OUTFIT_COLOR_COUNT, outfitPalette, RACE_IDS, RACES } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { hexToRgb, rgbToHsl, shadesOf, unpackRgba } from '../color';
import { alphaAt, pixelHash, samePixels, type PixelImage } from '../pixel-image';
import { bodyShape, HEAD_TOP } from './body-shape';
import { CharacterSheetFactory } from './character-factory';
import { characterFrameRect, PHASE1_CHARACTER_ANIMS } from './sheet-layout';

const factory = new CharacterSheetFactory();

/** Cam: hue 15–45°, đủ bão hoà và sáng (nâu đất/nâu da sẫm không tính là cam). */
function isOrange(rgb: { r: number; g: number; b: number }): boolean {
  const { h, s, l } = rgbToHsl(rgb);
  return h >= 15 && h <= 45 && s >= 50 && l >= 30 && l <= 80;
}

/** Xanh lam: hue 190–250°, có bão hoà. */
function isBlue(rgb: { r: number; g: number; b: number }): boolean {
  const { h, s } = rgbToHsl(rgb);
  return h >= 190 && h <= 250 && s >= 25;
}

const tones = (hex: string) => {
  const s = shadesOf(hex);
  return [s.light, s.base, s.dark].map((c) => unpackRgba(c));
};

/** Hàng trên cùng (trong frame) có pixel đặc của một lớp, xét mọi frame. */
function topmostRow(layer: PixelImage): number {
  let top = 32;
  for (const anim of PHASE1_CHARACTER_ANIMS) {
    for (let i = 0; i < anim.frames; i++) {
      const f = characterFrameRect(anim.state, i);
      for (let y = 0; y < top; y++) {
        for (let x = 0; x < 32; x++) {
          if (alphaAt(layer, f.x + x, f.y + y) > 0) {
            top = Math.min(top, y);
            break;
          }
        }
      }
    }
  }
  return top;
}

/** Mặt nạ bóng đen (alpha > 0, gồm viền) của frame `index` thuộc animation `state` trong sheet. */
function frameMask(
  sheet: PixelImage,
  state: (typeof PHASE1_CHARACTER_ANIMS)[number]['state'],
  index: number,
): Uint8Array {
  const f = characterFrameRect(state, index);
  const mask = new Uint8Array(32 * 32);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) mask[y * 32 + x] = alphaAt(sheet, f.x + x, f.y + y) > 0 ? 1 : 0;
  return mask;
}

/** Tỉ lệ giao / hợp của hai mặt nạ (1 = trùng khít). */
function iou(a: Uint8Array, b: Uint8Array): number {
  let inter = 0;
  let union = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] === 1 && b[k] === 1) inter += 1;
    if (a[k] === 1 || b[k] === 1) union += 1;
  }
  return union === 0 ? 1 : inter / union;
}

function silhouette(img: PixelImage): string {
  const f = characterFrameRect('idle', 0);
  let out = '';
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) out += alphaAt(img, f.x + x, f.y + y) > 0 ? '#' : '.';
  return out;
}

describe('bảng màu trang phục (D-41, D-47)', () => {
  it('Nhân Tộc không có màu cam ở màu chính, đai/viền và mọi sắc độ của chúng', () => {
    for (let o = 0; o < OUTFIT_COLOR_COUNT; o++) {
      const { main, trim } = outfitPalette('HUMAN', o);
      for (const rgb of [...tones(main), ...tones(trim)]) expect(isOrange(rgb), `outfitColor ${o}`).toBe(false);
    }
  });

  it('không tộc nào phối võ phục màu cam với đai/cổ tay/chi tiết xanh lam', () => {
    for (const race of RACE_IDS) {
      const accents = Object.values(RACES[race].palette.accents).filter((v): v is string => v !== undefined);
      for (let o = 0; o < OUTFIT_COLOR_COUNT; o++) {
        const { main, trim } = outfitPalette(race, o);
        if (!tones(main).some(isOrange)) continue;
        for (const hex of [trim, ...accents]) expect(tones(hex).some(isBlue), `${race} outfit ${o}`).toBe(false);
      }
    }
  });

  it('bộ kiểm cam/lam nhận đúng mẫu', () => {
    expect(isOrange(hexToRgb('#f08a24'))).toBe(true);
    expect(isOrange(hexToRgb('#7a5233'))).toBe(false); // đai nâu da
    expect(isBlue(hexToRgb('#3f6db0'))).toBe(true);
  });
});

describe('dáng và tóc (D-40, mục 4.2, 4.7)', () => {
  it('dáng nữ vai hẹp hơn dáng nam cùng tộc, đầu to hơn tương đối; chung chiều cao thân', () => {
    for (const race of RACE_IDS) {
      const male = bodyShape(race, 'MALE');
      const female = bodyShape(race, 'FEMALE');
      expect(female.shoulderW).toBeLessThan(male.shoulderW);
      expect(female.head.w * female.head.h).toBeGreaterThan(male.head.w * male.head.h);
      expect(female.head.y).toBe(male.head.y);
      const a = factory.layer(race, 'MALE', 0, 'body');
      const b = factory.layer(race, 'FEMALE', 0, 'body');
      expect(samePixels(a, b)).toBe(false);
    }
  });

  it('ba tộc nhận ra được bằng bóng đen ở cả hai dáng', () => {
    for (const gender of GENDERS) {
      const shapes = RACE_IDS.map((race) =>
        silhouette(factory.composeSheet(race, { gender, hairStyle: 0, hairColor: 0, outfitColor: 0 })),
      );
      expect(new Set(shapes).size).toBe(RACE_IDS.length);
    }
  });

  it('bóng đen hai tộc khác nhau rõ ở 1×: IoU trung bình ≤ 0,82 và lớn nhất ≤ 0,87 ở mọi animation', () => {
    // cùng dáng, cùng frame, mọi cặp kiểu tóc; trước khi Linh Tộc có vạt áo kéo đuôi và tóc phủ lưng: 0,84–0,92
    const sheets = new Map<string, PixelImage>();
    const sheetOf = (race: (typeof RACE_IDS)[number], gender: (typeof GENDERS)[number], hairStyle: number) => {
      const key = `${race}:${gender}:${hairStyle}`;
      let sheet = sheets.get(key);
      if (sheet === undefined) {
        sheet = factory.composeSheet(race, { gender, hairStyle, hairColor: 0, outfitColor: 0 });
        sheets.set(key, sheet);
      }
      return sheet;
    };
    for (const [a, b] of [
      ['HUMAN', 'SPIRIT'],
      ['HUMAN', 'BLOOD'],
      ['SPIRIT', 'BLOOD'],
    ] as const) {
      for (const anim of PHASE1_CHARACTER_ANIMS) {
        let sum = 0;
        let count = 0;
        let max = 0;
        for (const gender of GENDERS) {
          for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
            for (let h2 = 0; h2 < HAIR_STYLE_COUNT; h2++) {
              for (let i = 0; i < anim.frames; i++) {
                const v = iou(
                  frameMask(sheetOf(a, gender, h), anim.state, i),
                  frameMask(sheetOf(b, gender, h2), anim.state, i),
                );
                sum += v;
                count += 1;
                max = Math.max(max, v);
              }
            }
          }
        }
        expect(sum / count, `${a}~${b} ${anim.state} trung bình`).toBeLessThanOrEqual(0.82);
        expect(max, `${a}~${b} ${anim.state} lớn nhất`).toBeLessThanOrEqual(0.87);
      }
    }
  });

  it('4 kiểu tóc khác nhau ở cả hai dáng', () => {
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        const styles = Array.from(
          { length: HAIR_STYLE_COUNT },
          (_, h) =>
            pixelHash(factory.layer(race, gender, h, 'hairBack')) +
            pixelHash(factory.layer(race, gender, h, 'hairFront')),
        );
        expect(new Set(styles).size).toBe(HAIR_STYLE_COUNT);
      }
    }
  });

  it('tóc Nhân Tộc và Linh Tộc không nhô quá 1 hàng trên đỉnh đầu (không chỏm dựng, không ăng-ten)', () => {
    for (const race of ['HUMAN', 'SPIRIT'] as const) {
      for (const gender of GENDERS) {
        for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
          const top = Math.min(
            topmostRow(factory.layer(race, gender, h, 'hairFront')),
            topmostRow(factory.layer(race, gender, h, 'hairBack')),
            topmostRow(factory.layer(race, gender, h, 'body')),
          );
          expect(top, `${race} ${gender} hairStyle ${h}`).toBeGreaterThanOrEqual(HEAD_TOP - 1);
        }
      }
    }
  });

  it('sừng Huyết Tộc ngắn: không gì cao quá 3 hàng trên đỉnh đầu', () => {
    for (const gender of GENDERS) {
      expect(topmostRow(factory.layer('BLOOD', gender, 0, 'body'))).toBeGreaterThanOrEqual(HEAD_TOP - 3);
      for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
        expect(topmostRow(factory.layer('BLOOD', gender, h, 'hairFront'))).toBeGreaterThanOrEqual(HEAD_TOP - 1);
      }
    }
  });
});
