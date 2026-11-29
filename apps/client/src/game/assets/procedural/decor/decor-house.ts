// `decor_house` 96×80 pixel art (ASSETS.md mục 4.10): nhà gỗ mái ngói, cửa sổ ánh vàng ấm, móng đá; gốc (0.5, 1).
import { OUTLINE_COLOR } from '../key-colors';
import { addOutline } from '../outline';
import { createImage, fillRect, hline, setPixel, vline, type PixelImage } from '../pixel-image';
import { HOUSE_ROOF_TILE, HOUSE_STONE, HOUSE_WINDOW_GLOW, HOUSE_WINDOW_SHINE, HOUSE_WOOD } from './decor-palettes';

export const DECOR_HOUSE_WIDTH = 96;
export const DECOR_HOUSE_HEIGHT = 80;

const WALL_X0 = 10;
const WALL_X1 = 85;
const WALL_TOP = 40;
const WALL_BOTTOM = 75;
const ROOF_TOP = 8;

function paintFoundation(img: PixelImage): void {
  fillRect(img, 6, 76, 84, 4, HOUSE_STONE.base);
  hline(img, 6, 89, 76, HOUSE_STONE.light);
  for (let x = 12; x < 90; x += 10) vline(img, x, 77, 79, HOUSE_WOOD.dark);
}

function paintWalls(img: PixelImage): void {
  for (let y = WALL_TOP; y <= WALL_BOTTOM; y++) {
    hline(img, WALL_X0, WALL_X1, y, y % 4 === 3 ? HOUSE_WOOD.dark : y % 4 === 0 ? HOUSE_WOOD.light : HOUSE_WOOD.base);
  }
  for (const x of [WALL_X0, WALL_X0 + 1, WALL_X1 - 1, WALL_X1]) vline(img, x, WALL_TOP, WALL_BOTTOM, HOUSE_WOOD.dark);
  hline(img, WALL_X0, WALL_X1, WALL_TOP, HOUSE_WOOD.dark); // bóng mái hiên
}

function paintWindow(img: PixelImage, x: number, y: number, w: number, h: number): void {
  fillRect(img, x, y, w, h, HOUSE_WOOD.dark);
  fillRect(img, x + 1, y + 1, w - 2, h - 2, HOUSE_WINDOW_GLOW);
  const mx = x + Math.floor(w / 2);
  const my = y + Math.floor(h / 2);
  vline(img, mx, y + 1, y + h - 2, HOUSE_WOOD.dark);
  hline(img, x + 1, x + w - 2, my, HOUSE_WOOD.dark);
  hline(img, x + 2, mx - 2, y + 2, HOUSE_WINDOW_SHINE); // ánh phản chiếu ô trên-trái
  setPixel(img, x + 2, y + 3, HOUSE_WINDOW_SHINE);
  hline(img, x - 1, x + w, y + h, HOUSE_WOOD.light); // bậu cửa
}

function paintDoor(img: PixelImage): void {
  const x = 54;
  const w = 12;
  fillRect(img, x, 56, w, WALL_BOTTOM - 55, HOUSE_WOOD.dark);
  for (let i = 2; i < w - 1; i += 3) vline(img, x + i, 58, WALL_BOTTOM, HOUSE_WOOD.base);
  hline(img, x + 1, x + w - 2, 57, HOUSE_WOOD.base);
  setPixel(img, x + w - 3, 66, HOUSE_WINDOW_SHINE); // tay nắm
}

function paintRoof(img: PixelImage): void {
  for (let y = ROOF_TOP; y < WALL_TOP; y++) {
    const r = y - ROOF_TOP;
    const x0 = Math.max(1, 30 - r);
    const x1 = Math.min(DECOR_HOUSE_WIDTH - 2, 65 + r);
    const course = r % 4; // mỗi hàng ngói cao 4 pixel
    for (let x = x0; x <= x1; x++) {
      let c = HOUSE_ROOF_TILE.base;
      if (course === 0) c = HOUSE_ROOF_TILE.light;
      else if (course === 3) c = HOUSE_ROOF_TILE.dark;
      else if ((x + Math.floor(r / 4) * 3) % 6 === 0) c = HOUSE_ROOF_TILE.dark; // mạch ngói so le
      setPixel(img, x, y, c);
    }
  }
  hline(img, 30, 65, ROOF_TOP, HOUSE_ROOF_TILE.dark); // nóc
}

function paintChimney(img: PixelImage): void {
  fillRect(img, 68, 2, 8, 14, HOUSE_STONE.base);
  hline(img, 67, 76, 2, HOUSE_STONE.light);
  vline(img, 75, 3, 15, HOUSE_WOOD.dark);
  hline(img, 68, 74, 8, HOUSE_WOOD.dark);
}

export function renderDecorHouse(): PixelImage {
  const img = createImage(DECOR_HOUSE_WIDTH, DECOR_HOUSE_HEIGHT);
  paintChimney(img);
  paintWalls(img);
  paintRoof(img);
  paintWindow(img, 20, 48, 14, 12);
  paintWindow(img, 70, 48, 12, 12);
  paintDoor(img);
  paintFoundation(img);
  addOutline(img, OUTLINE_COLOR);
  return img;
}
