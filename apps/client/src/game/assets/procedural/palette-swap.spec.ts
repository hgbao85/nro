// Phối màu (ASSETS.md mục 4.4): thay đúng từng màu khoá (RGB chính xác, giữ alpha), không đụng màu khác.
import { HAIR_COLOR_COUNT, hairColorHex, OUTFIT_COLOR_COUNT, outfitPalette, RACE_IDS, RACES } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterShades, hexToRgba, withAlpha } from './color';
import { ALL_KEY_COLORS, isKeyColor, KEY_COLORS, OUTLINE_COLOR, SHADE_NAMES } from './key-colors';
import { applySwap, buildSwapTable, swappedColor } from './palette-swap';
import { createImage, getPixel, setPixel } from './pixel-image';

describe('palette swap', () => {
  it('12 màu khoá khác nhau và đúng bảng mục 4.4', () => {
    expect(new Set(ALL_KEY_COLORS).size).toBe(12);
    expect(KEY_COLORS.skin.base).toBe(hexToRgba('#ff00ff'));
    expect(KEY_COLORS.hair.dark).toBe(hexToRgba('#00b300'));
    expect(KEY_COLORS.outfit.light).toBe(hexToRgba('#66ffff'));
    expect(KEY_COLORS.trim.base).toBe(hexToRgba('#ffff00'));
    expect(isKeyColor(OUTLINE_COLOR)).toBe(false);
  });

  it('thay đúng từng màu khoá bằng sắc độ của bảng màu tộc, giữ alpha, bỏ qua màu khác', () => {
    const race = 'SPIRIT';
    const look = { hairColor: 2, outfitColor: 1 };
    const expected = {
      skin: characterShades(RACES[race].palette.skin),
      hair: characterShades(hairColorHex(race, look.hairColor)),
      outfit: characterShades(outfitPalette(race, look.outfitColor).main),
      trim: characterShades(outfitPalette(race, look.outfitColor).trim),
    };
    const img = createImage(16, 2);
    ALL_KEY_COLORS.forEach((c, i) => setPixel(img, i, 0, c));
    const others = [hexToRgba('#ff00fe'), hexToRgba('#fe00ff'), OUTLINE_COLOR, hexToRgba('#ffffff')];
    others.forEach((c, i) => setPixel(img, i, 1, c));
    setPixel(img, 12, 0, withAlpha(KEY_COLORS.hair.base, 128)); // màu khoá bán trong suốt
    setPixel(img, 13, 0, 0); // pixel trong suốt hoàn toàn giữ nguyên

    applySwap(img, buildSwapTable(race, look));

    let i = 0;
    for (const region of ['skin', 'hair', 'outfit', 'trim'] as const) {
      for (const shade of SHADE_NAMES) expect(getPixel(img, i++, 0)).toBe(expected[region][shade]);
    }
    expect(getPixel(img, 12, 0)).toBe(withAlpha(expected.hair.base, 128));
    expect(getPixel(img, 13, 0)).toBe(0);
    others.forEach((c, j) => expect(getPixel(img, j, 1)).toBe(c));
  });

  it('không tổ hợp nào của 3 tộc cho ra màu thay trùng màu khoá', () => {
    for (const race of RACE_IDS) {
      for (let hairColor = 0; hairColor < HAIR_COLOR_COUNT; hairColor++) {
        for (let outfitColor = 0; outfitColor < OUTFIT_COLOR_COUNT; outfitColor++) {
          const table = buildSwapTable(race, { hairColor, outfitColor });
          for (const key of ALL_KEY_COLORS) {
            const next = swappedColor(table, key);
            expect(next).toBeDefined();
            expect(isKeyColor(next ?? 0)).toBe(false);
          }
        }
      }
    }
  });
});
