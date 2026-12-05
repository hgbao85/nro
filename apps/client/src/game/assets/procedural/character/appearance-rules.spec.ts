// Quét MỌI tổ hợp preset (tộc × giới tính × kiểu tóc × màu tóc × màu trang phục): không tổ hợp nào vi phạm 3 điều
// cấm về tóc của D-48 (LEGAL.md mục 4) hay D-41/D-47; đặc điểm khai báo của kiểu tóc khớp với pixel thật.
import {
  GENDERS,
  HAIR_COLOR_COUNT,
  HAIR_STYLE_COUNT,
  hairColorHex,
  OUTFIT_COLOR_COUNT,
  RACE_IDS,
  RACES,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterShades, hexToRgb, unpackRgba } from '../color';
import { KEY_COLORS } from '../key-colors';
import { getPixel, type PixelImage } from '../pixel-image';
import {
  anyTone,
  hairComboViolations,
  HAIR_TRAITS,
  hairViolations,
  isBlackHair,
  isBlue,
  isOrange,
  isYellowGold,
  outfitViolations,
  type HairTraits,
} from './appearance-rules';
import { bodyShape, HEAD_TOP } from './body-shape';
import { CharacterSheetFactory } from './character-factory';
import { headCol } from './face';
import { MAX_HAIR_RISE } from './hair-kit';
import { characterFrameRect } from './sheet-layout';

const factory = new CharacterSheetFactory();
const HAIR_KEYS = new Set([KEY_COLORS.hair.light, KEY_COLORS.hair.base, KEY_COLORS.hair.dark]);

describe('bộ phân loại màu và kiểu tóc', () => {
  it('nhận đúng màu vàng/hoàng kim, đen, cam, xanh lam mẫu', () => {
    for (const hex of ['#e8c040', '#f0e0a0', '#d4a017', '#fff27a']) expect(isYellowGold(hex), hex).toBe(true);
    for (const hex of ['#7a4a2c', '#c8392b', '#ecebf5', '#b4b6c2', '#2f4fb0'])
      expect(isYellowGold(hex), hex).toBe(false);
    for (const hex of ['#23263a', '#2a2433', '#111111']) expect(isBlackHair(hex), hex).toBe(true);
    for (const hex of ['#2f4fb0', '#7a4a2c', '#a01c2e']) expect(isBlackHair(hex), hex).toBe(false);
    expect(isOrange(hexToRgb('#f08a24'))).toBe(true);
    expect(isOrange(hexToRgb('#7a5233'))).toBe(false); // nâu da
    expect(isBlue(hexToRgb('#3f6db0'))).toBe(true);
  });

  it('bộ kiểm báo đúng từng điều cấm khi gặp tổ hợp xấu', () => {
    const spiky: HairTraits = { form: 'spiky', spikedUp: true, radialSpikes: false, flameUpright: false };
    const tied: HairTraits = { form: 'tied', spikedUp: false, radialSpikes: false, flameUpright: false };
    expect(hairComboViolations(spiky, '#e8c040')).toEqual(['D-48a']);
    expect(hairComboViolations(tied, '#e8c040')).toEqual([]); // vàng chỉ được ở kiểu buộc/rủ
    expect(hairComboViolations({ ...spiky, radialSpikes: true }, '#1a1a1a')).toEqual(['D-48b']);
    expect(hairComboViolations({ ...tied, flameUpright: true }, '#3346a8')).toEqual(['D-48c']);
  });

  it('mỗi tộc khai báo đủ HAIR_STYLE_COUNT kiểu tóc', () => {
    for (const race of RACE_IDS) expect(HAIR_TRAITS[race]).toHaveLength(HAIR_STYLE_COUNT);
  });
});

describe('quét mọi tổ hợp preset (D-48 a/b/c, D-41, D-47)', () => {
  it('không tổ hợp nào vi phạm', () => {
    let combos = 0;
    const bad: string[] = [];
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        for (let hairStyle = 0; hairStyle < HAIR_STYLE_COUNT; hairStyle++) {
          for (let hairColor = 0; hairColor < HAIR_COLOR_COUNT; hairColor++) {
            for (let outfitColor = 0; outfitColor < OUTFIT_COLOR_COUNT; outfitColor++) {
              combos += 1;
              const v = [...hairViolations(race, hairStyle, hairColor), ...outfitViolations(race, outfitColor)];
              if (v.length > 0)
                bad.push(`${race} ${gender} h${hairStyle} c${hairColor} o${outfitColor}: ${v.join(',')}`);
            }
          }
        }
      }
    }
    expect(combos).toBe(288);
    expect(bad).toEqual([]);
  });

  it('không tộc nào có màu tóc vàng/hoàng kim; Nhân Tộc không có màu cam ở trang phục', () => {
    for (const race of RACE_IDS) {
      for (let c = 0; c < HAIR_COLOR_COUNT; c++)
        expect(isYellowGold(hairColorHex(race, c)), `${race} c${c}`).toBe(false);
    }
    for (const o of RACES.HUMAN.palette.outfitColors) {
      expect(anyTone(o.main, isOrange) || anyTone(o.trim, isOrange)).toBe(false);
    }
  });

  it('da Nhân Tộc không ngả cam ở mọi sắc độ (ghi chú QA M2)', () => {
    const s = characterShades(RACES.HUMAN.palette.skin);
    for (const c of [s.light, s.base, s.dark]) expect(isOrange(unpackRgba(c))).toBe(false);
  });
});

/** Ô tóc (màu khoá tóc) của frame idle_0 trong hai lớp tóc. */
function hairCells(race: (typeof RACE_IDS)[number], gender: (typeof GENDERS)[number], style: number) {
  const f = characterFrameRect('idle', 0);
  const cells: { x: number; y: number }[] = [];
  const layers: PixelImage[] = [
    factory.layer(race, gender, style, 'hairBack'),
    factory.layer(race, gender, style, 'hairFront'),
  ];
  for (const layer of layers) {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) if (HAIR_KEYS.has(getPixel(layer, f.x + x, f.y + y))) cells.push({ x, y });
    }
  }
  return cells;
}

describe('đặc điểm khai báo của kiểu tóc khớp pixel thật', () => {
  it.each(RACE_IDS)('%s: nhô ≤ 4 hàng; kiểu không nhọn nhô ≤ 1 hàng; kiểu nhọn vuốt hẳn về sau', (race) => {
    for (const gender of GENDERS) {
      const head = bodyShape(race, gender).head;
      const backLimit = head.x + headCol(5, gender === 'FEMALE'); // 2/3 sau của đầu
      for (let style = 0; style < HAIR_STYLE_COUNT; style++) {
        const traits = HAIR_TRAITS[race][style];
        const cells = hairCells(race, gender, style);
        const label = `${race} ${gender} hairStyle ${style}`;
        const top = Math.min(...cells.map((c) => c.y));
        expect(HEAD_TOP - top, label).toBeLessThanOrEqual(MAX_HAIR_RISE);
        if (traits?.spikedUp !== true) {
          expect(HEAD_TOP - top, label).toBeLessThanOrEqual(1);
          continue;
        }
        // phần nhô quá 1 hàng nằm ở 2/3 sau của đầu (không toả ra phía trước), chỏm cao nhất ở nửa sau (không dựng
        // thẳng giữa đỉnh đầu như ngọn lửa)
        const raised = cells.filter((c) => c.y <= HEAD_TOP - 2);
        expect(raised.length, label).toBeGreaterThan(0);
        for (const c of raised) expect(c.x, label).toBeLessThanOrEqual(backLimit);
        const peak = cells.filter((c) => c.y === top);
        for (const c of peak) expect(c.x, label).toBeLessThan(head.x + head.w / 2);
      }
    }
  });
});
