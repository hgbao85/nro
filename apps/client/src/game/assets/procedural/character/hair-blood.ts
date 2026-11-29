// Kiểu tóc Huyết Tộc (ASSETS.md mục 4.7): 0 cắt sát, 1 dài vuốt ra sau giữa hai sừng, 2 buộc đuôi thấp, 3 tết hai
// bên. Hàng trên đỉnh đầu chừa chỗ cho hai sừng (sừng nằm ở lớp thân).
import { setPixel } from '../pixel-image';
import { paintBraid, paintCap, paintStrand, type HairStyleArt } from './hair-kit';
import { HAIR } from './paint-kit';

const HORN_INSET = 2; // hàng y0 − 1 chỉ phủ giữa hai sừng

export const BLOOD_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — cắt sát: một lớp mỏng ôm đầu
    back: () => undefined,
    front: (img, rig) => paintCap(img, rig, { top: false, rows: 1, backDepth: 2, fringe: 'none' }),
  },
  {
    // 1 — dài vuốt ra sau, giữa hai sừng
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 2, y: y, length: rig.shape.female ? 9 : 7, width: 2, sweep: 2, taper: true });
    },
    front: (img, rig) => paintCap(img, rig, { top: true, topInset: HORN_INSET, backDepth: 3, fringe: 'none' }),
  },
  {
    // 2 — buộc đuôi thấp ở gáy
    back: (img, rig) => {
      const { x, y } = rig.head;
      setPixel(img, x - 1, y + 5, HAIR.dark); // dây buộc
      paintStrand(img, rig, { x: x - 2, y: y + 5, length: rig.shape.female ? 8 : 6, width: 2, taper: true });
    },
    front: (img, rig) => paintCap(img, rig, { top: true, topInset: HORN_INSET, backDepth: 4, fringe: 'none' }),
  },
  {
    // 3 — tết hai bên: một bím sau gáy, một bím trước tai
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintBraid(img, rig, x - 1, y + 3, rig.shape.female ? 9 : 7);
    },
    front: (img, rig) => {
      paintCap(img, rig, { top: true, topInset: HORN_INSET, backDepth: 3, fringe: 'none' });
      const { x, y } = rig.head;
      paintBraid(img, rig, x + 2, y + 5, rig.shape.female ? 7 : 5, 0.5);
    },
  },
];
