// Tileset (ASSETS.md mục 4.8, tileset-layout.ts): kích thước, đùn viền 1 px, margin/spacing, thứ tự ThemeTile.
import {
  COLLISION_TILE_COUNT,
  COLLISION_TILESET_COLUMNS,
  THEME_TILE_COUNT,
  THEME_TILESET_COLUMNS,
  ThemeTile,
  TILE_SIZE,
  tilesetImageSize,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { ART_SCALE, MAP_THEMES } from '../../texture-keys';
import { alphaAt, colorSet, getPixel, pixelHash, samePixels, scaleNearest, type PixelImage } from '../pixel-image';
import { renderCollisionTileset, renderThemeTileArt, renderThemeTileset, tileOrigin } from './tileset';

const ART = TILE_SIZE / ART_SCALE;

function opaqueCount(img: PixelImage, y0 = 0, y1 = img.height - 1): number {
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < img.width; x++) if (alphaAt(img, x, y) > 0) n++;
  return n;
}

function expectExtruded(sheet: PixelImage, index: number, columns: number): void {
  const { x, y } = tileOrigin(index, columns);
  const last = TILE_SIZE - 1;
  for (let i = 0; i < TILE_SIZE; i++) {
    expect(getPixel(sheet, x + i, y - 1)).toBe(getPixel(sheet, x + i, y));
    expect(getPixel(sheet, x + i, y + TILE_SIZE)).toBe(getPixel(sheet, x + i, y + last));
    expect(getPixel(sheet, x - 1, y + i)).toBe(getPixel(sheet, x, y + i));
    expect(getPixel(sheet, x + TILE_SIZE, y + i)).toBe(getPixel(sheet, x + last, y + i));
  }
  expect(getPixel(sheet, x - 1, y - 1)).toBe(getPixel(sheet, x, y));
  expect(getPixel(sheet, x + TILE_SIZE, y + TILE_SIZE)).toBe(getPixel(sheet, x + last, y + last));
}

describe.each(MAP_THEMES)('tiles_%s', (theme) => {
  const sheet = renderThemeTileset(theme);

  it('8 cột, 16 ô, ảnh 272×68 đúng tileset-layout', () => {
    expect([sheet.width, sheet.height]).toEqual([272, 68]);
    expect(tilesetImageSize(THEME_TILESET_COLUMNS, THEME_TILE_COUNT)).toEqual({ width: 272, height: 68 });
  });

  it('mỗi ô là ô vẽ 16×16 phóng ×2, đặt sau margin 1 / spacing 2 và đùn viền 1 px', () => {
    for (let i = 0; i < THEME_TILE_COUNT; i++) {
      const art = scaleNearest(renderThemeTileArt(theme, i as ThemeTile), ART_SCALE);
      const { x, y } = tileOrigin(i, THEME_TILESET_COLUMNS);
      expect(x).toBe(1 + (i % 8) * 34);
      for (let yy = 0; yy < TILE_SIZE; yy++) {
        for (let xx = 0; xx < TILE_SIZE; xx++) expect(getPixel(sheet, x + xx, y + yy)).toBe(getPixel(art, xx, yy));
      }
      expectExtruded(sheet, i, THEME_TILESET_COLUMNS);
    }
  });

  it('ô đất (0..7) là ô đặc; platform có mặt trên dày 3 pixel art và phần dưới thưa', () => {
    for (let i = ThemeTile.GROUND_TOP; i <= ThemeTile.PATH_TOP; i++) {
      expect(opaqueCount(renderThemeTileArt(theme, i as ThemeTile)), `ô ${i}`).toBeGreaterThanOrEqual(ART * ART - 1);
    }
    for (const i of [ThemeTile.PLATFORM_LEFT, ThemeTile.PLATFORM_MID, ThemeTile.PLATFORM_RIGHT]) {
      const art = renderThemeTileArt(theme, i);
      expect(opaqueCount(art, 0, 2)).toBeGreaterThanOrEqual(3 * ART - 1);
      expect(opaqueCount(art, 3, ART - 1)).toBeLessThan((ART - 3) * ART * 0.25);
      expect(opaqueCount(art, 8, ART - 1)).toBe(0);
    }
  });

  it('ô trang trí (11..15) nền trong suốt, chạm đáy ô', () => {
    for (let i = ThemeTile.FENCE; i <= ThemeTile.PEBBLES; i++) {
      const art = renderThemeTileArt(theme, i as ThemeTile);
      expect(opaqueCount(art, 0, 0), `ô ${i}`).toBe(0);
      expect(opaqueCount(art, ART - 1, ART - 1), `ô ${i}`).toBeGreaterThan(0);
    }
  });

  it('16 ô khác nhau, ≤ 16 màu, alpha chỉ 0 hoặc 255', () => {
    const arts = Array.from({ length: THEME_TILE_COUNT }, (_, i) => renderThemeTileArt(theme, i as ThemeTile));
    expect(new Set(arts.map(pixelHash)).size).toBe(THEME_TILE_COUNT);
    expect(colorSet(sheet).size).toBeLessThanOrEqual(16);
    for (let i = 3; i < sheet.data.length; i += 4) expect([0, 255]).toContain(sheet.data[i]);
  });

  it('tất định: sinh lại ra cùng byte', () => {
    expect(samePixels(renderThemeTileset(theme), sheet)).toBe(true);
  });
});

describe('tiles_collision', () => {
  it('2 cột, 2 ô, ảnh 68×34; ô rắn đỏ bán trong suốt, ô platform có vạch ngang phía trên', () => {
    const sheet = renderCollisionTileset();
    expect([sheet.width, sheet.height]).toEqual([68, 34]);
    expect(tilesetImageSize(COLLISION_TILESET_COLUMNS, COLLISION_TILE_COUNT)).toEqual({ width: 68, height: 34 });
    for (let i = 0; i < COLLISION_TILE_COUNT; i++) expectExtruded(sheet, i, COLLISION_TILESET_COLUMNS);
    const solid = tileOrigin(0, COLLISION_TILESET_COLUMNS);
    const platform = tileOrigin(1, COLLISION_TILESET_COLUMNS);
    expect(alphaAt(sheet, solid.x + 16, solid.y + 16)).toBeLessThan(255);
    expect(alphaAt(sheet, platform.x + 16, platform.y)).toBe(255);
    expect(alphaAt(sheet, platform.x + 16, platform.y + 20)).toBeLessThan(255);
  });
});
