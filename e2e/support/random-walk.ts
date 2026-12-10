// Chuỗi thao tác bàn phím ngẫu nhiên tái lập được (P1-42 world-prediction, NT1-23 two-players): chạy, đi bộ, nhảy,
// nhảy khi chạy, đứng, đổi hướng; PRNG có seed (ghi vào file đính kèm để chạy lại đúng chuỗi). Giữ nhân vật trong đoạn
// x ∈ [xMin, xMax] bằng cách quay đầu khi ra ngoài. Trước mỗi thao tác và sau thao tác cuối đọc một lần trạng thái nhẹ
// của trang (`predicted.x`, focus, hộp thoại đang mở; vài ms) và ghi lại cùng thao tác, để kiểm nhân vật có thật sự đi
// theo phím không (support/walk-progress.ts).
import type { Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';

/** mulberry32: PRNG 32 bit đủ cho chuỗi thao tác tái lập được. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type Dir = 'left' | 'right' | null;

export interface Move {
  dir: Dir;
  walk: boolean;
  jump: boolean;
  ms: number;
}

export interface WalkBand {
  xMin: number;
  xMax: number;
}

export function nextMove(rand: () => number, x: number, band: WalkBand): Move {
  const ms = 150 + Math.floor(rand() * 850);
  const roll = rand();
  let dir: Dir = roll < 0.4 ? 'left' : roll < 0.8 ? 'right' : null;
  if (x < band.xMin) dir = 'right';
  if (x > band.xMax) dir = 'left';
  return { dir, walk: dir !== null && rand() < 0.3, jump: rand() < 0.35, ms };
}

/** Giữ phím của thao tác `move.ms` ms rồi nhả; trả Date.now() lúc trang đã nhận mọi phím giữ (keyboard.down trả về). */
export async function perform(page: Page, move: Move): Promise<number> {
  const keys: string[] = [];
  if (move.walk) keys.push('ShiftLeft');
  if (move.dir === 'left') keys.push('KeyA');
  if (move.dir === 'right') keys.push('KeyD');
  for (const key of keys) await page.keyboard.down(key);
  const downAt = Date.now();
  try {
    if (move.jump) {
      const tap = Math.min(80, move.ms);
      await page.keyboard.down('Space');
      await page.waitForTimeout(tap);
      await page.keyboard.up('Space');
      await page.waitForTimeout(move.ms - tap);
    } else {
      await page.waitForTimeout(move.ms);
    }
  } finally {
    for (const key of keys.reverse()) await page.keyboard.up(key);
  }
  return downAt;
}

/** Trạng thái nhẹ của một trang: vị trí dự đoán của mình, focus, hộp thoại đang mở. */
export interface PageProbe {
  /** Date.now() của tiến trình test ngay trước lần đọc. */
  at: number;
  /** `self.predicted.x`; null khi chưa có `__DW_DEBUG__.self`. */
  x: number | null;
  /** Focus ở ô nhập (input, textarea, select, contenteditable): keydown ở đó không điều khiển nhân vật. */
  editable: boolean;
  /** `data-testid` của hộp thoại đang mở (`role="dialog"` hoặc `aria-modal`, ui/modal.tsx); cửa sổ game khoá phím. */
  dialogs: string[];
}

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

export async function readPageProbe(page: Page): Promise<PageProbe> {
  const at = Date.now();
  const r = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const tag = el?.tagName.toUpperCase() ?? '';
    const editable = el !== null && (el.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT');
    const nodes = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
    const dialogs = Array.from(nodes, (n) => n.getAttribute('data-testid') ?? n.tagName.toLowerCase());
    return { x: (window as DebugWindow).__DW_DEBUG__?.self?.predicted.x ?? null, editable, dialogs };
  });
  return { at, ...r };
}

/** Một thao tác của bước đi và lần đọc trang ngay trước nó. */
export interface WalkStep {
  move: Move;
  /** Lần đọc trước thao tác (`x` khác null). */
  probe: PageProbe & { x: number };
  /** Date.now() lúc trang đã nhận mọi phím giữ của thao tác. */
  downAt: number;
}

export interface WalkResult {
  seed: number;
  moves: number;
  durationMs: number;
  steps: WalkStep[];
  /** Lần đọc sau thao tác cuối. */
  end: PageProbe & { x: number };
}

async function readSelfProbe(page: Page): Promise<PageProbe & { x: number }> {
  const probe = await readPageProbe(page);
  const x = probe.x;
  if (x === null) {
    throw new Error('__DW_DEBUG__.self chưa có (client không ở dev, chưa vào màn Game hoặc map chưa dựng)');
  }
  return { ...probe, x };
}

/** Đi ngẫu nhiên trong `durationMs` với seed `seed` (mặc định theo đồng hồ); trả seed, các thao tác và lần đọc cuối. */
export async function randomWalk(page: Page, durationMs: number, band: WalkBand, seed?: number): Promise<WalkResult> {
  const usedSeed = seed ?? Date.now() % 1_000_000_007;
  const rand = prng(usedSeed);
  const startedAt = Date.now();
  const steps: WalkStep[] = [];
  while (Date.now() - startedAt < durationMs) {
    const probe = await readSelfProbe(page);
    const move = nextMove(rand, probe.x, band);
    const downAt = await perform(page, move);
    steps.push({ move, probe, downAt });
  }
  const walkedMs = Date.now() - startedAt;
  const end = await readSelfProbe(page);
  return { seed: usedSeed, moves: steps.length, durationMs: walkedMs, steps, end };
}
