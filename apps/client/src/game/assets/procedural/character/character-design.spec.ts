// Ràng buộc thiết kế (D-48, ASSETS.md mục 4.2/4.6/4.7, D-40, A-185): tỉ lệ chibi, mắt anime, viền chọn lọc, bóng đen
// nhận ra được giữa các tộc và giữa hai dáng Linh Tộc, sừng Huyết Tộc. Điều cấm màu/tóc: appearance-rules.spec.ts.
import { GENDERS, HAIR_STYLE_COUNT, RACE_IDS, RACES, type Gender, type Race } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterShades, lumaOf, outlineShade, rgbToHsl, unpackRgba } from '../color';
import { KEY_COLORS, OUTLINE_COLOR } from '../key-colors';
import { alphaAt, getPixel, pixelHash, samePixels, type PixelImage } from '../pixel-image';
import { bodyShape, GROUND_Y, HEAD_TOP } from './body-shape';
import { CharacterSheetFactory } from './character-factory';
import { characterOutlinePicker } from './character-outline';
import { MAX_HAIR_RISE } from './hair-kit';
import { EYE_HIGHLIGHT, LINE_COLOR } from './paint-kit';
import { framePose } from './poses';
import { HORN_RISE } from './race-blood';
import { buildRig } from './rig';
import { characterFrameRect, PHASE1_CHARACTER_ANIMS } from './sheet-layout';

const factory = new CharacterSheetFactory();
type State = (typeof PHASE1_CHARACTER_ANIMS)[number]['state'];

const sheets = new Map<string, PixelImage>();
function sheetOf(race: Race, gender: Gender, hairStyle: number): PixelImage {
  const key = `${race}:${gender}:${hairStyle}`;
  let sheet = sheets.get(key);
  if (sheet === undefined) {
    sheet = factory.composeSheet(race, { gender, hairStyle, hairColor: 0, outfitColor: 0 });
    sheets.set(key, sheet);
  }
  return sheet;
}

/** Hàng trên cùng (trong frame) có pixel đặc của một lớp, xét mọi frame. */
function topmostRow(layer: PixelImage): number {
  let top = 32;
  for (const anim of PHASE1_CHARACTER_ANIMS) {
    for (let i = 0; i < anim.frames; i++) {
      const f = characterFrameRect(anim.state, i);
      for (let y = 0; y < top; y++) {
        for (let x = 0; x < 32; x++) if (alphaAt(layer, f.x + x, f.y + y) > 0) top = Math.min(top, y);
      }
    }
  }
  return top;
}

/** Mặt nạ bóng đen (alpha > 0, gồm viền) của một frame trong sheet. */
function frameMask(sheet: PixelImage, state: State, index: number): Uint8Array {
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

/** IoU trung bình nam ~ nữ cùng kiểu tóc của một tộc, trên mọi frame GĐ1. */
function genderIou(race: Race): number {
  let sum = 0;
  let count = 0;
  for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
    for (const anim of PHASE1_CHARACTER_ANIMS) {
      for (let i = 0; i < anim.frames; i++) {
        sum += iou(
          frameMask(sheetOf(race, 'MALE', h), anim.state, i),
          frameMask(sheetOf(race, 'FEMALE', h), anim.state, i),
        );
        count += 1;
      }
    }
  }
  return sum / count;
}

describe('tỉ lệ chibi và mặt anime (D-48, mục 4.2)', () => {
  it('đầu cao 10 pixel art trên tổng 22 (≈ 1 : 2,2), dáng nữ đầu rộng hơn, vai hẹp hơn', () => {
    for (const race of RACE_IDS) {
      const male = bodyShape(race, 'MALE');
      const female = bodyShape(race, 'FEMALE');
      for (const s of [male, female]) {
        expect(s.head.y).toBe(HEAD_TOP);
        expect(s.head.h).toBe(10);
        expect((GROUND_Y - HEAD_TOP + 1) / s.head.h).toBeGreaterThanOrEqual(1.8);
        expect((GROUND_Y - HEAD_TOP + 1) / s.head.h).toBeLessThanOrEqual(2.2);
      }
      expect(female.shoulderW).toBeLessThan(male.shoulderW);
      expect(female.head.w).toBeGreaterThan(male.head.w);
      expect(samePixels(factory.layer(race, 'MALE', 0, 'body'), factory.layer(race, 'FEMALE', 0, 'body'))).toBe(false);
    }
  });

  it('mỗi frame có 2 mắt 2×3 với đúng 1 pixel sáng mỗi mắt, mày đậm xếch chữ V và điểm sáng gò má', () => {
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        const body = factory.layer(race, gender, 0, 'body');
        const f = characterFrameRect('idle', 0);
        const highlights: { x: number; y: number }[] = [];
        for (let y = 0; y < 32; y++)
          for (let x = 0; x < 32; x++)
            if (getPixel(body, f.x + x, f.y + y) === EYE_HIGHLIGHT) highlights.push({ x, y });
        expect(highlights, `${race} ${gender}`).toHaveLength(2);
        const iris = RACES[race].palette.eyes;
        const line = (x: number, y: number): boolean => getPixel(body, f.x + x, f.y + y) === LINE_COLOR;
        highlights.forEach(({ x, y }, k) => {
          expect(line(x, y - 1) && line(x + 1, y - 1), `${race} ${gender} hàng mi`).toBe(true);
          for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [1, 1],
          ] as const) {
            expect(getPixel(body, f.x + x + dx, f.y + y + dy), `${race} mống mắt`).toBe(characterShades(iris).base);
          }
          // mày: đầu trong (phía sống mũi) hạ sát mi ở hàng 5 của đầu, đuôi ngoài cao hơn 1 hàng (nét quyết tâm)
          const [inner, outer] = k === 0 ? [x + 1, x] : [x, x + 1];
          expect(line(inner, y - 2) && !line(inner, y - 3), `${race} ${gender} đầu mày trong`).toBe(true);
          expect(line(outer, y - 3) && !line(outer, y - 2), `${race} ${gender} đuôi mày ngoài`).toBe(true);
        });
        const { head } = buildRig(bodyShape(race, gender), framePose('idle', 0));
        const cheek = getPixel(body, f.x + head.x + head.w - 1, f.y + head.y + 8);
        expect(cheek, `${race} ${gender} gò má`).toBe(KEY_COLORS.skin.light);
      }
    }
  });

  it('viền chọn lọc: màu viền theo vật liệu kề, không đen tuyền, tối hơn vật liệu bên trong', () => {
    for (const race of RACE_IDS) {
      const look = { gender: 'MALE' as const, hairStyle: 0, hairColor: 0, outfitColor: 0 };
      const pick = characterOutlinePicker(race, look);
      const sheet = factory.composeSheet(race, look);
      const f = characterFrameRect('idle', 0);
      const edge = new Set<number>();
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          if (alphaAt(sheet, f.x + x, f.y + y) === 0) continue;
          const open = [alphaAt(sheet, f.x + x - 1, f.y + y), alphaAt(sheet, f.x + x + 1, f.y + y)].includes(0);
          if (open || alphaAt(sheet, f.x + x, f.y + y - 1) === 0) edge.add(getPixel(sheet, f.x + x, f.y + y));
        }
      }
      expect(edge.size, race).toBeGreaterThanOrEqual(2); // viền đổi màu theo vật liệu, không một màu chung
      for (const c of edge) expect(c >>> 8, race).not.toBe(0); // không #000000
      const skin = characterShades(RACES[race].palette.skin);
      expect(lumaOf(pick(0xff00ffff))).toBeLessThan(lumaOf(skin.dark)); // viền cạnh da (màu khoá da gốc)
      expect(lumaOf(pick(0x12345678))).toBe(lumaOf(OUTLINE_COLOR)); // chi tiết khác dùng viền chung
    }
  });

  it('mọi màu của bảng màu tộc: viền < sắc độ tối < sắc độ gốc (HSL L), kể cả tóc đen và áo đen sắt', () => {
    for (const race of RACE_IDS) {
      const p = RACES[race].palette;
      const accents = Object.values(p.accents).filter((v): v is string => v !== undefined);
      const all = [p.skin, ...p.hairColors, ...p.outfitColors.flatMap((o) => [o.main, o.trim]), ...accents];
      for (const hex of all) {
        const l = (c: number): number => rgbToHsl(unpackRgba(c)).l;
        const s = characterShades(hex);
        expect(l(outlineShade(hex)), `${race} ${hex} viền`).toBeLessThan(l(s.dark));
        expect(l(s.dark), `${race} ${hex} tối`).toBeLessThan(l(s.base));
      }
    }
  });
});

describe('bóng đen (A-185, D-48, ghi chú QA M2)', () => {
  it('ba tộc có bóng đen idle_0 khác nhau ở cả hai dáng', () => {
    for (const gender of GENDERS) {
      const shapes = RACE_IDS.map((race) => frameMask(sheetOf(race, gender, 0), 'idle', 0).join(''));
      expect(new Set(shapes).size).toBe(RACE_IDS.length);
    }
  });

  it('hai tộc bất kỳ khác nhau ở 1×: IoU trung bình ≤ 0,82 và lớn nhất ≤ 0,87 ở mọi animation', () => {
    // cùng dáng, cùng frame, mọi cặp kiểu tóc (A-185, A-283): giữ ngưỡng cũ dù đầu chibi chiếm gần nửa bóng đen —
    // Linh Tộc nam có vạt khăn bay sau lưng và vạt choàng xoè, tóc buộc thấp Nhân Tộc gọn 2 pixel.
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

  it('Linh Tộc nam và nữ khác hẳn nhau: IoU nam~nữ ≤ 0,86 và thấp hơn hai tộc kia ít nhất 0,03', () => {
    const spirit = genderIou('SPIRIT');
    expect(spirit).toBeLessThanOrEqual(0.86);
    expect(genderIou('HUMAN') - spirit).toBeGreaterThanOrEqual(0.03);
    expect(genderIou('BLOOD') - spirit).toBeGreaterThanOrEqual(0.03);
  });
});

describe('tóc và sừng (D-48, A-174)', () => {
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

  it('không lớp nào nhô quá 4 hàng trên đỉnh đầu ở mọi frame; sừng Huyết Tộc ≤ 3 hàng', () => {
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
          for (const kind of ['hairBack', 'hairFront', 'body'] as const) {
            const top = topmostRow(factory.layer(race, gender, h, kind));
            expect(top, `${race} ${gender} ${h} ${kind}`).toBeGreaterThanOrEqual(HEAD_TOP - MAX_HAIR_RISE);
          }
        }
      }
    }
    for (const gender of GENDERS) {
      expect(topmostRow(factory.layer('BLOOD', gender, 0, 'body'))).toBe(HEAD_TOP - HORN_RISE);
      expect(topmostRow(factory.layer('HUMAN', gender, 0, 'body'))).toBe(HEAD_TOP);
      expect(topmostRow(factory.layer('SPIRIT', gender, 0, 'body'))).toBe(HEAD_TOP);
    }
  });

  it('sừng Huyết Tộc dày 2 pixel ở gốc và luôn lộ trên mũ tóc (ghi chú QA M2)', () => {
    const horn = RACES.BLOOD.palette.accents.horn;
    expect(horn).toBeDefined();
    const tones = new Set(Object.values(characterShades(horn ?? '#000000')));
    const f = characterFrameRect('idle', 0);
    for (const gender of GENDERS) {
      for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
        const sheet = sheetOf('BLOOD', gender, h);
        let count = 0;
        let baseRow = 0;
        for (let y = 0; y < 32; y++) {
          for (let x = 0; x < 32; x++) {
            if (!tones.has(getPixel(sheet, f.x + x, f.y + y))) continue;
            if (y < HEAD_TOP + 1) count += 1;
            if (y === HEAD_TOP - 1) baseRow += 1;
          }
        }
        expect(count, `${gender} hairStyle ${h}`).toBeGreaterThanOrEqual(14);
        expect(baseRow, `${gender} hairStyle ${h}`).toBeGreaterThanOrEqual(5); // 2 sừng × gốc 2–3 pixel
      }
    }
  });
});
