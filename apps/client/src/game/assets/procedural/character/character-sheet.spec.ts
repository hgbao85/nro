// Sheet nhân vật (ASSETS.md mục 4.2–4.4): bố cục 202×168, frame 32×32 cách 2 px, chân chạm hàng 31, đủ 288 tổ hợp
// không sót màu khoá, ≤ 24 màu, ≤ 300 KB, tất định.
import { GENDERS, HAIR_COLOR_COUNT, HAIR_STYLE_COUNT, OUTFIT_COLOR_COUNT, RACE_IDS, type Appearance } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { isKeyColor, KEY_COLORS } from '../key-colors';
import { alphaAt, colorSet, getPixel, samePixels, type PixelImage } from '../pixel-image';
import { CharacterSheetFactory } from './character-factory';
import { poseFrameCount } from './poses';
import {
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_WIDTH,
  characterFrameRect,
  characterFrames,
  PHASE1_CHARACTER_ANIMS,
} from './sheet-layout';

const factory = new CharacterSheetFactory();
const SKIN_KEYS = new Set([KEY_COLORS.skin.light, KEY_COLORS.skin.base, KEY_COLORS.skin.dark]);

function everyAppearance(): Appearance[] {
  const out: Appearance[] = [];
  for (const gender of GENDERS) {
    for (let hairStyle = 0; hairStyle < HAIR_STYLE_COUNT; hairStyle++) {
      for (let hairColor = 0; hairColor < HAIR_COLOR_COUNT; hairColor++) {
        for (let outfitColor = 0; outfitColor < OUTFIT_COLOR_COUNT; outfitColor++) {
          out.push({ gender, hairStyle, hairColor, outfitColor });
        }
      }
    }
  }
  return out;
}

function rowHasOpaque(img: PixelImage, x0: number, y: number, w: number): boolean {
  for (let x = x0; x < x0 + w; x++) if (alphaAt(img, x, y) > 0) return true;
  return false;
}

describe('bố cục sheet', () => {
  it('202×168 px, 5 hàng theo AnimId, frame `{state}_{i}` đúng số frame mục 4.3', () => {
    expect([CHARACTER_SHEET_WIDTH, CHARACTER_SHEET_HEIGHT]).toEqual([202, 168]);
    expect(PHASE1_CHARACTER_ANIMS.map((a) => [a.state, a.frames, a.fps, a.loop])).toEqual([
      ['idle', 4, 6, true],
      ['walk', 6, 10, true],
      ['run', 6, 14, true],
      ['jump', 2, 10, false],
      ['fall', 2, 8, true],
    ]);
    expect(characterFrames()).toHaveLength(20);
    for (const a of PHASE1_CHARACTER_ANIMS) expect(poseFrameCount(a.state), a.state).toBe(a.frames);
    expect(characterFrameRect('run', 5)).toEqual({ name: 'run_5', x: 170, y: 68, width: 32, height: 32 });
    expect(characterFrameRect('fall', 1)).toEqual({ name: 'fall_1', x: 34, y: 136, width: 32, height: 32 });
  });
});

describe.each(RACE_IDS)('sheet %s', (race) => {
  it.each(GENDERS)(
    'dáng %s: khe 2 px trong suốt, frame mặt đất chạm hàng 31, không chạm mép trên/trái/phải',
    (gender) => {
      for (let hairStyle = 0; hairStyle < HAIR_STYLE_COUNT; hairStyle++) {
        const sheet = factory.composeSheet(race, { gender, hairStyle, hairColor: 0, outfitColor: 0 });
        expect([sheet.width, sheet.height]).toEqual([202, 168]);
        for (let k = 0; k < 5; k++) {
          const gx = k * 34 + 32;
          for (let y = 0; y < sheet.height; y++) expect(alphaAt(sheet, gx, y) + alphaAt(sheet, gx + 1, y)).toBe(0);
        }
        for (let k = 0; k < 4; k++) {
          const gy = k * 34 + 32;
          expect(rowHasOpaque(sheet, 0, gy, sheet.width) || rowHasOpaque(sheet, 0, gy + 1, sheet.width)).toBe(false);
        }
        for (const anim of PHASE1_CHARACTER_ANIMS) {
          for (let i = 0; i < anim.frames; i++) {
            const f = characterFrameRect(anim.state, i);
            const grounded = anim.state === 'idle' || anim.state === 'walk' || anim.state === 'run';
            if (grounded) expect(rowHasOpaque(sheet, f.x, f.y + 31, 32), f.name).toBe(true);
            expect(rowHasOpaque(sheet, f.x, f.y, 32), f.name).toBe(false);
            for (let y = 0; y < 32; y++) {
              // không chi tiết nào chạm mép trái/phải frame (không bị cắt mất)
              expect(alphaAt(sheet, f.x, f.y + y) + alphaAt(sheet, f.x + 31, f.y + y), f.name).toBe(0);
            }
          }
        }
      }
    },
  );

  it('đủ tổ hợp ngoại hình: không sót màu khoá, ≤ 24 màu, ≤ 300 KB RGBA, alpha 0/255', () => {
    for (const appearance of everyAppearance()) {
      const sheet = factory.composeSheet(race, appearance);
      const colors = colorSet(sheet);
      for (const c of colors) expect(isKeyColor(c)).toBe(false);
      expect(colors.size).toBeLessThanOrEqual(24);
      expect(sheet.data.length).toBeLessThanOrEqual(300 * 1024);
      for (let i = 3; i < sheet.data.length; i += 4) {
        const a = sheet.data[i] ?? 0;
        if (a !== 0 && a !== 255) throw new Error(`alpha ${a} ở ${race}`);
      }
    }
  });

  it('thân từ gót tới đỉnh đầu 22 pixel art (hàng 10..31) ở frame idle_0, cả hai dáng', () => {
    for (const gender of GENDERS) {
      const body = factory.layer(race, gender, 0, 'body');
      const f = characterFrameRect('idle', 0);
      let skinTop = -1;
      for (let y = 0; y < 32 && skinTop < 0; y++) {
        for (let x = 0; x < 32; x++) {
          if (SKIN_KEYS.has(getPixel(body, f.x + x, f.y + y))) {
            skinTop = y;
            break;
          }
        }
      }
      expect(skinTop).toBe(10);
      expect(rowHasOpaque(body, f.x, f.y + 31, 32)).toBe(true);
    }
  });

  it('tất định: bộ sinh mới cho cùng byte', () => {
    const a: Appearance = { gender: 'FEMALE', hairStyle: 3, hairColor: 2, outfitColor: 1 };
    expect(samePixels(new CharacterSheetFactory().composeSheet(race, a), factory.composeSheet(race, a))).toBe(true);
  });
});
