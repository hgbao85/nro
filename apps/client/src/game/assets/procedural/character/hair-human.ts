// Kiểu tóc Nhân Tộc (D-48, ASSETS.md mục 4.7): 0 tóc nhọn vuốt ngược về sau (các chỏm nghiêng hẳn về sau, không
// toả đều, không dựng thẳng), 1 ngắn xù + khăn buộc trán buông 2 dải, 2 đuôi ngựa buộc cao, 3 tóc dài buộc thấp sau
// gáy. Dáng nữ: cùng kiểu nhưng tóc dài hơn. Tóc thường, không phát sáng.
import { setPixel } from '../pixel-image';
import { both, paintStrand, paintTail, tpl, type HairStyleArt } from './hair-kit';
import { HAIR, TRIM } from './paint-kit';

// Mẫu: ký tự 0 của mỗi chuỗi = cột −3 của đầu, chuỗi 0 = hàng −4 (4 hàng trên đỉnh đầu).
const SPIKY = tpl(3, 4, [
  '...............',
  '..h...h........',
  '..hH..hH.......',
  'h.hHHhhHHh.....',
  '.hHHHLHHLHHh...',
  '..hHHHLHHLHHH..',
  '.hHHHHHHHHHHHH.',
  '..hHHHhHh.Hh.H.',
  '...HH..........',
  '...Hh..........',
  '...h...........',
]);

const HEADBAND = tpl(3, 4, [
  '...............',
  '...............',
  '...h.h.........',
  '..hHHhHHhHHh...',
  '..hHHHLLHHHHH..',
  '..hHHHHHLHHHHh.',
  '..tTTTTKKTTTTT.',
  '..hHH.Hh.H.hH..',
  '...HH..........',
  '...hh..........',
]);

const PONYTAIL = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '....TTHHHH.....',
  '...HHHLLHHHh...',
  '..hHHHHLLHHHHh.',
  '..hHHHHHHHHHHHh',
  '...HHHHHhHHh.H.',
  '...hH..........',
  '...h...........',
]);

const LOW_TIED = tpl(3, 4, [
  '...............',
  '...............',
  '...............',
  '.....HHHHH.....',
  '...hHHLLHHHh...',
  '..hHHHHHLHHHHh.',
  '..HHHHHHHHHHHH.',
  '..HHHhHH.hHhHH.',
  '..HHH..........',
  '..HHH..........',
  '..hHh..........',
]);

const longer = (female: boolean, base: number, add: number): number => base + (female ? add : 0);

export const HUMAN_HAIR: readonly HairStyleArt[] = [
  {
    // 0 — nhọn vuốt ngược về sau; dáng nữ thêm mảng tóc sau gáy dài ngang vai
    back: (img, rig) => {
      if (!rig.shape.female) return;
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 2, y: y + 4, length: 7, width: 3, sweep: 1, taper: true });
    },
    front: both(SPIKY),
  },
  {
    // 1 — ngắn xù + khăn buộc trán, dải khăn buông sau gáy (bay theo chuyển động)
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintTail(img, rig, x - 1, y + 2, longer(rig.shape.female, 4, 1), [0, 1, 1, 2, 3], TRIM, 2);
      if (rig.shape.female) paintStrand(img, rig, { x: x - 1, y: y + 4, length: 6, width: 3, taper: true });
    },
    front: both(HEADBAND),
  },
  {
    // 2 — đuôi ngựa buộc cao: cong ra sau từ đỉnh gáy rồi rủ xuống
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintTail(img, rig, x, y - 1, 3, [0, 0, 1], HAIR, 3);
      paintStrand(img, rig, { x: x - 4, y: y + 1, length: longer(rig.shape.female, 6, 4), width: 3, taper: true });
    },
    front: both(PONYTAIL),
  },
  {
    // 3 — tóc dài buộc thấp sau gáy, đuôi gọn rộng 2 pixel rủ sát lưng (không phủ vùng bờm tóc Linh Tộc, A-283)
    back: (img, rig) => {
      const { x, y } = rig.head;
      paintStrand(img, rig, { x: x - 1, y: y + 7, length: longer(rig.shape.female, 6, 2), width: 2, taper: true });
      setPixel(img, x, y + 7, TRIM.dark);
    },
    front: both(LOW_TIED),
  },
];
