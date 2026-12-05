// E2E dự đoán phía client (P1-42; NT1-23 phần tiêu chí của P1-42; QA WLD-11): 120 s đi lại ngẫu nhiên bằng bàn phím
// (chạy, đi bộ, nhảy, nhảy khi chạy, đứng) → số lần server sửa vị trí lệch hơn 2 px (`self.correctionsOver2Px`) ≤ 2.
// Bước đi sinh từ PRNG có seed (ghi trong file đính kèm để chạy lại đúng chuỗi), giữ nhân vật trong đoạn
// x ∈ [180, 780] của `dawn_village` (nền phẳng, không hố, không portal, vùng chung của các spec không đếm người chơi).
// Chạy riêng bằng `--workers=1` (T5); kèm ghi chú tải máy vì máy bận có thể làm khung hình bị dồn.
import { expect, test, type Page } from '@playwright/test';
import { enterWorld, readDebug, selfOf } from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';

const WALK_DURATION_MS = 120_000;
const CORRECTIONS_OVER_2PX_MAX = 2;
const X_MIN = 180;
const X_MAX = 780;

test.skip(({ browserName }) => browserName !== 'chromium', 'Spec nặng chỉ chạy trên Chromium (T4)');

/** mulberry32: PRNG 32 bit đủ cho chuỗi thao tác tái lập được. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Dir = 'left' | 'right' | null;
interface Move {
  dir: Dir;
  walk: boolean;
  jump: boolean;
  ms: number;
}

function nextMove(rand: () => number, x: number): Move {
  const ms = 150 + Math.floor(rand() * 850);
  const roll = rand();
  let dir: Dir = roll < 0.4 ? 'left' : roll < 0.8 ? 'right' : null;
  if (x < X_MIN) dir = 'right';
  if (x > X_MAX) dir = 'left';
  return { dir, walk: dir !== null && rand() < 0.3, jump: rand() < 0.35, ms };
}

async function perform(page: Page, move: Move): Promise<void> {
  const keys: string[] = [];
  if (move.walk) keys.push('ShiftLeft');
  if (move.dir === 'left') keys.push('KeyA');
  if (move.dir === 'right') keys.push('KeyD');
  for (const key of keys) await page.keyboard.down(key);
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
}

test(
  '120 s đi lại ngẫu nhiên: không quá 2 lần sửa vị trí lệch > 2 px (P1-42)',
  { tag: '@slow' },
  async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 480, y: 512 }, namePrefix: 'Prd' });
    const seed = Date.now() % 1_000_000_007;
    const rand = prng(seed);
    const probe = startLoadProbe();
    const startedAt = Date.now();
    let moves = 0;
    while (Date.now() - startedAt < WALK_DURATION_MS) {
      const self = selfOf(await readDebug(page));
      await perform(page, nextMove(rand, self.predicted.x));
      moves += 1;
    }
    await page.waitForTimeout(500); // để snapshot cuối reconcile xong
    const load = probe.stop();
    const frame = await readDebug(page);
    const self = selfOf(frame);
    const result = {
      seed,
      moves,
      durationMs: Date.now() - startedAt,
      corrections: self.corrections,
      correctionsOver2Px: self.correctionsOver2Px,
      predicted: self.predicted,
      server: self.server,
      fps: frame.fps,
      pingMs: frame.pingMs,
      load,
    };
    await attachJson(testInfo, 'prediction-2min', result);
    expect(frame.connection).toBe('active');
    expect(self.correctionsOver2Px, load.note).toBeLessThanOrEqual(CORRECTIONS_OVER_2PX_MAX);
  },
);
