// Kiểu tóc Nhân Tộc (ASSETS.md mục 4.7): 0 ngắn gọn gàng, 1 buộc đuôi ngựa, 2 rối tự nhiên (tóc ngắn lòa xòa rủ
// xuống trán và tai, KHÔNG có chỏm nhọn dựng ngược), 3 búi tròn sau gáy. Tóc thường, không phát sáng.
import { setPixel } from '../pixel-image';
import { paintBun, paintCap, paintStrand, type HairStyleArt } from './hair-kit';
import { HAIR } from './paint-kit';

const none = (): void => undefined;

export const HUMAN_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — ngắn gọn gàng; dáng nữ để tóc ngang cằm
    back: none,
    front: (img, rig) => paintCap(img, rig, { top: true, backDepth: rig.shape.female ? 5 : 2, fringe: 'short' }),
  },
  {
    // 1 — buộc đuôi ngựa
    back: (img, rig) => {
      const { x, y } = rig.head;
      setPixel(img, x - 1, y + 2, HAIR.dark); // dây buộc
      paintStrand(img, rig, { x: x - 2, y: y + 2, length: rig.shape.female ? 9 : 7, width: 2, taper: true });
    },
    front: (img, rig) => paintCap(img, rig, { top: true, backDepth: 2, fringe: 'short' }),
  },
  {
    // 2 — rối tự nhiên: lọn ngắn rủ xuống, mép trên phẳng
    back: (img, rig) => {
      if (!rig.shape.female) return;
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 1, y: y + 2, length: 6, width: 2 });
    },
    front: (img, rig) => paintCap(img, rig, { top: true, backDepth: 3, fringe: 'messy' }),
  },
  {
    // 3 — búi tròn sau gáy
    back: (img, rig) => {
      const { x, y } = rig.head;
      const r = rig.shape.female ? 2.5 : 2;
      paintBun(img, x - 1 + Math.round(rig.tail.dx / 2), y + 4 + Math.round(rig.tail.dy / 2), r);
    },
    front: (img, rig) => paintCap(img, rig, { top: true, backDepth: 2, fringe: 'short' }),
  },
];
