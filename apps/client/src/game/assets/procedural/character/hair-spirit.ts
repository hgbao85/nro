// Kiểu tóc Linh Tộc (D-48, ASSETS.md mục 4.7, A-185): tóc dài điểm pha lê — 0 dài thẳng kẹp pha lê, 1 đuôi ngựa buộc
// cao chuỗi hạt pha lê, 2 tết dài một bên, 3 mái nhọn vuốt ngược về sau + bờm dài sau lưng. Mọi kiểu có mảng tóc dài
// phủ lưng (nhận diện bóng đen của tộc); dáng nữ tóc xoã dài tới hông, dáng nam gọn, ngắn tới ngang vai. Mái rẽ giữa,
// chừa rune trên trán; không gì nhô lên như ăng-ten (LEGAL.md mục 4).
import { setPixel } from '../pixel-image';
import { both, paintBraid, paintStrand, paintTail, tpl, type HairPainter, type HairStyleArt } from './hair-kit';
import { HAIR } from './paint-kit';

const WAVE = [0, 0, 1, 1, 0, 0, -1, -1] as const;

const STRAIGHT = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '.....HHHHH.....',
  '...hHHLLHHHh...',
  '..hHHHHLLHHHH..',
  '..HHHCHHHHHHHh.',
  '..HHHHHh.hHHH..',
  '..HHHH.........',
  '..HHHh.........',
  '..hHH..........',
  '...H...........',
]);

const HIGH_TAIL = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '....CCHHHH.....',
  '...HHHLLHHHh...',
  '..hHHHHLLHHHH..',
  '..hHHHHHHHHHHh.',
  '...HHHHh.hHH.H.',
  '...HH..........',
  '...hh..........',
]);

const SIDE_BRAID = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '.....HHHHH.....',
  '...hHHLLHHHh...',
  '..hHHHHHLHHHH..',
  '..HHHHHHHHHHHh.',
  '..HHHHHh.hHh...',
  '..HHHH.........',
  '..hHHH.........',
]);

const SWEPT = tpl(3, 4, [
  '...............',
  '.h.............',
  '.hH..h.........',
  '..hHHhH..h.....',
  'hHHHHHLHHHh....',
  '.hHHHLHHLHHHh..',
  '..hHHHHHHHHHHh.',
  '...HHHHh.hHH.H.',
  '..HHH..........',
  '..hHH..........',
]);

const len = (female: boolean, male: number, fem: number): number => (female ? fem : male);

/** Mảng tóc sau lưng rộng 4 pixel: nam ngắn tới ngang vai (nhường lưng cho vạt khăn), nữ xoã dài tới hông. */
const mane =
  (y0: number, wave = false): HairPainter =>
  (img, rig) => {
    const { x, y } = rig.head;
    const f = rig.shape.female;
    paintStrand(img, rig, {
      x: x - 3,
      y: y + y0,
      length: len(f, 8, 15),
      width: 4,
      taper: true,
      ...(wave ? { wave: WAVE } : {}),
    });
  };

export const SPIRIT_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — dài thẳng, kẹp pha lê
    back: mane(2),
    front: both(STRAIGHT),
  },
  {
    // 1 — đuôi ngựa buộc cao, chuỗi hạt pha lê dọc đuôi tóc
    back: (img, rig, fixed) => {
      const { x, y } = rig.head;
      const f = rig.shape.female;
      paintTail(img, rig, x + 1, y - 1, 3, [0, 0, 1], HAIR, 3);
      const beads = (k: number) => (k === 3 || k === 7 ? fixed.crystal : undefined);
      paintStrand(img, rig, { x: x - 3, y: y + 1, length: len(f, 8, 14), width: 3, wave: WAVE, taper: true }, beads);
    },
    front: both(HIGH_TAIL),
  },
  {
    // 2 — tết dài một bên vắt qua vai trước; phần tóc còn lại xoã sau lưng
    back: mane(3),
    front: (img, rig, fixed) => {
      both(SIDE_BRAID)(img, rig, fixed);
      const { x, y } = rig.head;
      paintBraid(img, rig, x + 2, y + 8, len(rig.shape.female, 6, 8), 0.5);
      if (fixed.crystal !== undefined) setPixel(img, x + 2, y + 8, fixed.crystal); // vòng pha lê buộc bím
    },
  },
  {
    // 3 — mái nhọn vuốt ngược về sau, bờm dài sau lưng gợn sóng
    back: mane(2, true),
    front: both(SWEPT),
  },
];
