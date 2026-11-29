// Kiểu tóc Linh Tộc (ASSETS.md mục 4.7): tóc dài bồng bềnh điểm pha lê — 0 dài thẳng kẹp pha lê, 1 dài gợn sóng
// chuỗi hạt pha lê, 2 tết dài một bên, 3 buộc nửa đầu vòng pha lê. Trán để trống cho rune; không gì nhô lên khỏi
// đỉnh đầu (LEGAL.md mục 4). Mọi kiểu đều có mảng tóc dài phủ lưng tới ngang eo: nét nhận diện bóng đen của tộc.
import { setPixel } from '../pixel-image';
import { paintBraid, paintBun, paintCap, paintStrand, type HairStyleArt, type HairPainter } from './hair-kit';
import { HAIR } from './paint-kit';

const WAVE = [0, 0, 1, 1, 0, 0, -1, -1] as const;

const spiritCap: HairPainter = (img, rig) => {
  paintCap(img, rig, { top: true, backDepth: 4, fringe: 'none' });
  const { x, y } = rig.head;
  for (let k = 0; k < 5; k++) setPixel(img, x + 2, y + 2 + k, k === 4 ? HAIR.dark : HAIR.base); // lọn mai trước tai
  setPixel(img, x + 3, y + 2, HAIR.base);
};

const length = (female: boolean, base: number): number => base + (female ? 2 : 0);

export const SPIRIT_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — dài thẳng, kẹp pha lê
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 2, y: y + 1, length: length(rig.shape.female, 13), width: 3, taper: true });
    },
    front: (img, rig, fixed) => {
      spiritCap(img, rig, fixed);
      if (fixed.crystal !== undefined) setPixel(img, rig.head.x + 3, rig.head.y + 1, fixed.crystal); // kẹp pha lê
    },
  },
  {
    // 1 — dài gợn sóng, chuỗi hạt pha lê
    back: (img, rig, fixed) => {
      const { x, y } = rig.head;
      const beads = (k: number) => (k === 4 || k === 8 ? fixed.crystal : undefined);
      paintStrand(
        img,
        rig,
        { x: x - 2, y: y + 1, length: length(rig.shape.female, 13), width: 3, wave: WAVE, taper: true },
        beads,
      );
    },
    front: spiritCap,
  },
  {
    // 2 — tết dài một bên, vắt qua vai trước; phần tóc còn lại xoã sau lưng
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 1, y: y + 1, length: length(rig.shape.female, 12), width: 2, sweep: 1 });
    },
    front: (img, rig, fixed) => {
      spiritCap(img, rig, fixed);
      const { x, y } = rig.head;
      paintBraid(img, rig, x + 3, y + 6, length(rig.shape.female, 8), 0.5);
    },
  },
  {
    // 3 — buộc nửa đầu, vòng pha lê
    back: (img, rig, fixed) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 2, y: y + 2, length: length(rig.shape.female, 12), width: 3, taper: true });
      paintBun(img, x - 1, y + 1, 1.5);
      if (fixed.crystal !== undefined) setPixel(img, x, y + 2, fixed.crystal); // vòng pha lê
    },
    front: spiritCap,
  },
];
