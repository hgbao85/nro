// Ô trang trí nền trước/sau (ThemeTile 11..15): hàng rào, bụi cây, cỏ, hoa, sỏi — nền trong suốt, chạm đáy ô.
import { chance, randInt } from '../prng';
import { getPixel, hline, setPixel, vline } from '../pixel-image';
import { TILE_ART_SIZE, type TilePainter } from './tile-ground';

const LAST = TILE_ART_SIZE - 1;

export const paintFence: TilePainter = (img, t) => {
  for (const y of [7, 11]) {
    hline(img, 0, LAST, y, t.wood.base);
    hline(img, 0, LAST, y + 1, t.wood.dark);
  }
  for (const x of [3, 11]) {
    vline(img, x, 4, LAST, t.wood.light);
    vline(img, x + 1, 4, LAST, t.wood.dark);
    setPixel(img, x, 3, t.wood.light); // đầu cọc vát
  }
};

/** Khối tròn hợp từ các đường tròn (so khoảng cách bình phương, không lượng giác). */
function blobMask(circles: readonly (readonly [number, number, number])[]): (x: number, y: number) => boolean {
  return (x, y) => circles.some(([cx, cy, r]) => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r);
}

export const paintBush: TilePainter = (img, t, rng) => {
  const inside = blobMask([
    [5, 11, 4.6],
    [10, 10, 5.2],
    [8, 13, 4],
  ]);
  for (let y = 4; y <= LAST; y++) {
    for (let x = 0; x <= LAST; x++) {
      if (!inside(x, y)) continue;
      const edgeTop = !inside(x, y - 1) || !inside(x - 1, y);
      const edgeBottom = !inside(x, y + 1) || !inside(x + 1, y) || y === LAST;
      let c = t.grass.base;
      if (edgeTop) c = t.grass.light;
      else if (edgeBottom) c = t.grass.dark;
      else if (chance(rng, 0.12)) c = t.grass.dark;
      else if (chance(rng, 0.08)) c = t.grass.light;
      setPixel(img, x, y, c);
    }
  }
};

export const paintGrassTuft: TilePainter = (img, t, rng) => {
  for (const x of [1, 3, 4, 7, 9, 10, 13, 14]) {
    const h = randInt(rng, 2, 5);
    for (let i = 0; i < h; i++) {
      const y = LAST - i;
      const lean = i >= 3 ? 1 : 0; // ngọn nghiêng theo gió
      setPixel(img, x + lean, y, i === h - 1 ? t.grass.light : i === 0 ? t.grass.dark : t.grass.base);
    }
  }
};

export const paintFlowers: TilePainter = (img, t, rng) => {
  const blooms: readonly (readonly [number, number])[] = [
    [3, 10],
    [8, 11],
    [12, 9],
  ];
  blooms.forEach(([x, top], i) => {
    vline(img, x, top + 1, LAST, t.grass.dark);
    if (chance(rng, 0.7)) setPixel(img, x + 1, LAST - 1, t.grass.base); // lá
    const petal = i % 2 === 0 ? t.petalA : t.petalB;
    const center = i % 2 === 0 ? t.petalB : t.petalA;
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      setPixel(img, x + dx, top + dy, petal);
    }
    setPixel(img, x, top, center);
  });
};

export const paintPebbles: TilePainter = (img, t) => {
  const stones: readonly (readonly [number, number, number])[] = [
    [2, 14, 3],
    [7, 13, 4],
    [12, 14, 2],
  ];
  for (const [x, y, w] of stones) {
    hline(img, x, x + w - 1, y, t.stone.light);
    for (let yy = y + 1; yy <= LAST; yy++) hline(img, x - 1, x + w - 1, yy, t.stone.base);
    for (let yy = y + 1; yy <= LAST; yy++) setPixel(img, x + w - 1, yy, t.stone.dark);
    hline(img, x - 1, x + w - 1, LAST, t.stone.dark);
    if (getPixel(img, x - 1, y) === 0) setPixel(img, x - 1, y + 1, t.stone.light);
  }
};
