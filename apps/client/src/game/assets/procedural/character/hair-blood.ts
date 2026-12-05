// Kiểu tóc Huyết Tộc (D-48, ASSETS.md mục 4.7): 0 cắt ngắn nhọn vuốt ngược về sau, 1 dài vuốt ngược giữa hai sừng,
// 2 buộc đuôi thấp, 3 tết hai bên. Sừng (lớp thân) được vẽ lại lên trên mũ tóc để luôn rõ ở mọi kiểu tóc.
import { setPixel } from '../pixel-image';
import { paintBraid, paintStrand, paintTemplate, tpl, type HairTemplate, type HairStyleArt } from './hair-kit';
import { TRIM, type RaceFixedColors } from './paint-kit';
import { paintHorns } from './race-blood';
import type { Rig } from './rig';
import type { PixelImage } from '../pixel-image';

const CROP = tpl(3, 4, [
  '...............',
  '...............',
  '.h.............',
  '.hHh..h..h.....',
  'hHHHHHHLHHHh...',
  '.hHHHHHLHHHHH..',
  '..hHHHHHHHHHHh.',
  '..hHHHh.H.hH...',
  '...Hh..........',
  '...h...........',
]);

const SLICK = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '....HHHHHH.....',
  '..hHHHLLLHHh...',
  '.hHHHHHHHLHHH..',
  '.hHHHHHHHHHHh..',
  '..HHHH.........',
  '..HHHh.........',
  '..hHH..........',
]);

const LOW_TAIL = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '....HHHHHH.....',
  '..hHHHLLHHHh...',
  '.hHHHHHHLHHHH..',
  '..HHHHHHHHHHHh.',
  '..HHHHHh.Hh.H..',
  '..HHH..........',
  '..hHH..........',
  '...T...........',
]);

const BRAIDS = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '....HHHHHH.....',
  '..hHHHLLHHHh...',
  '.hHHHHHLHHHHH..',
  '..HHHHHHHHHHHh.',
  '..HHHHhH.hH.H..',
  '..HHH..........',
]);

/** Mũ tóc rồi vẽ lại sừng lên trên. */
const withHorns =
  (t: HairTemplate) =>
  (img: PixelImage, rig: Rig, fixed: RaceFixedColors): void => {
    paintTemplate(img, rig, t, fixed);
    paintHorns(img, rig, fixed);
  };

const len = (female: boolean, male: number, fem: number): number => (female ? fem : male);

export const BLOOD_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — cắt ngắn, chỏm nhọn vuốt ngược về sau; dáng nữ thêm lọn gáy
    back: (img, rig) => {
      if (!rig.shape.female) return;
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 1, y: y + 4, length: 5, width: 2, sweep: 1, taper: true });
    },
    front: withHorns(CROP),
  },
  {
    // 1 — dài vuốt ngược giữa hai sừng, bờm rủ sau lưng
    back: (img, rig) => {
      const { x, y } = rig.head;
      const f = rig.shape.female;
      paintStrand(img, rig, { x: x - 3, y: y + 1, length: len(f, 8, 12), width: 3, sweep: 2, taper: true });
    },
    front: withHorns(SLICK),
  },
  {
    // 2 — buộc đuôi thấp ở gáy
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 1, y: y + 7, length: len(rig.shape.female, 6, 9), width: 2, taper: true });
      setPixel(img, x, y + 7, TRIM.dark);
    },
    front: withHorns(LOW_TAIL),
  },
  {
    // 3 — tết hai bên: một bím trước tai, một bím sau gáy
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintBraid(img, rig, x - 1, y + 4, len(rig.shape.female, 7, 10));
    },
    front: (img, rig, fixed) => {
      withHorns(BRAIDS)(img, rig, fixed);
      const { x, y } = rig.head;
      paintBraid(img, rig, x + 1, y + 5, len(rig.shape.female, 6, 8), 0.5);
    },
  },
];
