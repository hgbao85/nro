// A có thật sự đi theo phím của test suốt bước đi NT1-23 không (support/smooth-validity.ts). Thao tác từ bên ngoài
// vào cửa sổ trình duyệt (chạy có đầu) có thể làm A đứng yên mà không ai di chuyển: Enter hoặc bấm chuột vào ô chat
// (keydown trên ô nhập bị bỏ qua, input/keyboard-controls.ts), phím C/M/O hay nút menu HUD mở cửa sổ (khoá phím,
// input-state.ts). B vẫn nhận `world:snapshot` mỗi tick nên các cổng D-01 vẫn có thể đạt dù A chỉ đi một phần lượt.
//
// Một thao tác có hướng là "kẹt" khi `predicted.x` của A không đổi từ lần đọc trước nó tới lần đọc kế tiếp và vị trí
// đang vẽ của A (bộ lấy mẫu) đứng yên suốt khoảng đó, trong khi trang A đã vẽ frame trải ít nhất DRAWN_SPAN_MS sau khi
// nhận phím. Khi đó chắc chắn đã có ít nhất một bước cố định 50 ms sau phím (frame dài vẫn chạy ≥ 1 bước,
// prediction-system.ts) và bước đó có phím nhờ chốt "đã nhấn" (A-230); nhân vật nhận phím thì x đổi (trên đất ≥ 5,5 px
// mỗi bước). Thao tác sang trái luôn bắt đầu ở x ≥ xMin, sang phải ở x ≤ xMax (random-walk.ts), nên không bắt đầu sát
// tường. Trang không vẽ đủ frame (đứng hình) thì không kết luận được: chỉ đếm riêng, cổng FPS bắt trường hợp đó.
import type { PageProbe, WalkResult } from './random-walk';
import type { SmoothRecord } from './smooth-sampler';
import { sharedGame } from './shared';

/** Sai số vị trí: nhân vật đứng yên giữ nguyên toạ độ. */
const SAME_PX = 0.01;
/** Frame của A vẽ sau khi trang nhận phím trải ít nhất chừng này (`now` của frame) thì đã có ≥ 1 bước có phím đó. */
const DRAWN_SPAN_MS = 2 * sharedGame.TICK_MS;
const FIRST_STUCK_MAX = 5;

/**
 * Cửa sổ game, mở bằng phím C/M/O hoặc nút menu HUD (khoá phím di chuyển). Hộp thoại khác (bị kick…) là trạng thái
 * game.
 */
export const GAME_WINDOW_IDS: ReadonlySet<string> = new Set([
  'character-info-window',
  'world-map-window',
  'settings-window',
]);

export interface StuckMove {
  index: number;
  dir: 'left' | 'right';
  ms: number;
  x: number;
  /** Khoảng `now` giữa frame đầu và cuối A vẽ từ lúc trang nhận phím tới lần đọc kế tiếp. */
  drawnSpanMs: number;
}

export interface UiEvidence {
  /** Số lần đọc thấy focus ở ô nhập. */
  editable: number;
  /** Số lần đọc thấy cửa sổ game đang mở (GAME_WINDOW_IDS). */
  gameWindow: number;
  /** Số lần đọc thấy hộp thoại khác đang mở. */
  otherDialog: number;
  /** `data-testid` của mọi hộp thoại đã thấy (không trùng). */
  dialogIds: string[];
}

export interface WalkProgress {
  /** Số thao tác có hướng. */
  directional: number;
  /** Thao tác có hướng bị kẹt (xem đầu file): phím không tới nhân vật. */
  stuck: number;
  /** x không đổi nhưng trang A không vẽ đủ frame để kết luận (đứng hình); không làm lượt không hợp lệ. */
  stuckUndrawn: number;
  firstStuck: StuckMove[];
  /** Số bản ghi mẫu của A (0: không kiểm được). */
  recordsA: number;
  /** Focus và hộp thoại của A ở mọi lần đọc trong bước đi. */
  ui: UiEvidence;
}

export function uiEvidence(probes: readonly PageProbe[]): UiEvidence {
  const ids = new Set<string>();
  let editable = 0;
  let gameWindow = 0;
  let otherDialog = 0;
  for (const p of probes) {
    if (p.editable) editable += 1;
    if (p.dialogs.some((d) => GAME_WINDOW_IDS.has(d))) gameWindow += 1;
    if (p.dialogs.some((d) => !GAME_WINDOW_IDS.has(d))) otherDialog += 1;
    for (const d of p.dialogs) ids.add(d);
  }
  return { editable, gameWindow, otherDialog, dialogIds: [...ids] };
}

/** Frame A ghi trong [from, to] (Date.now(), cùng đồng hồ hệ thống): khoảng `now` và A có xê dịch trên màn không. */
function drawnBetween(records: readonly SmoothRecord[], from: number, to: number): { span: number; moved: boolean } {
  let first: SmoothRecord | null = null;
  let last: SmoothRecord | null = null;
  let ref: [number, number] | null = null;
  let moved = false;
  for (const r of records) {
    if (r.w < from || r.w > to) continue;
    first ??= r;
    last = r;
    if (r.s === null) continue;
    ref ??= r.s;
    if (Math.hypot(r.s[0] - ref[0], r.s[1] - ref[1]) > SAME_PX) moved = true;
  }
  return { span: first === null || last === null ? 0 : last.t - first.t, moved };
}

/** Đếm thao tác có hướng bị kẹt và bằng chứng focus/hộp thoại của A trong bước đi. */
export function walkProgress(walk: WalkResult, recordsA: readonly SmoothRecord[]): WalkProgress {
  let directional = 0;
  let stuck = 0;
  let stuckUndrawn = 0;
  const firstStuck: StuckMove[] = [];
  walk.steps.forEach((step, index) => {
    const dir = step.move.dir;
    if (dir === null) return;
    directional += 1;
    const next = walk.steps[index + 1]?.probe ?? walk.end;
    if (Math.abs(next.x - step.probe.x) > SAME_PX) return;
    const drawn = drawnBetween(recordsA, step.downAt, next.at);
    if (drawn.moved) return;
    if (drawn.span < DRAWN_SPAN_MS) {
      stuckUndrawn += 1;
      return;
    }
    stuck += 1;
    if (firstStuck.length < FIRST_STUCK_MAX) {
      firstStuck.push({ index, dir, ms: step.move.ms, x: step.probe.x, drawnSpanMs: drawn.span });
    }
  });
  const ui = uiEvidence([...walk.steps.map((s) => s.probe), walk.end]);
  return { directional, stuck, stuckUndrawn, firstStuck, recordsA: recordsA.length, ui };
}
