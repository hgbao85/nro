// E2E bố cục toast `system-notice` (QA-P1-11; MASTER_SPEC Phần 17; A-268 và A-351): vào game
// khi DB có 2 thông báo đang hiệu lực của seed (sự kiện + bảo trì, gửi qua `system:notice` ở lần kích hoạt đầu, A-203).
// Bộ lấy mẫu cài vào trang trước khi vào game (addInitScript, chạy mỗi requestAnimationFrame) ghi trên MỌI khung có
// toast: hình hộp từng toast, hình hộp nhân vật mình (sprite + nameplate, tính từ camera/self của `__DW_DEBUG__`) và
// các phần tử HUD, cảm ứng, chat cần tránh. Không đo thời gian (chỉ có hạn chống treo):
// - 740×360 ngang (Pixel 7 landscape, DPR 2,625): mỗi lúc tối đa 1 toast, lần lượt hiện đủ cả 2 với chữ nguyên văn;
//   không toast nào chồng nhân vật, góc HUD, vùng joystick, nút cảm ứng hay khung chat.
// - 1366×768: bố cục cũ giữ nguyên: 2 toast cùng hiện, xếp chồng giữa phía trên cách mép trên 8 px, không chồng gì.
// Firefox không hỗ trợ `isMobile`: ở đó 740×360 chạy chỉ với viewport + DPR (chế độ PC, hàng nút C/M/O góc trên phải).
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { getPublicStatus } from './support/api';
import { overlaps, type Box } from './support/boxes';
import { expect, test } from './support/fixtures';
import { enterWorld, type DwDebugSnapshot } from './support/game';
import { attachJson } from './support/machine-load';

const LOW_LANDSCAPE = { width: 740, height: 360 };
const DESKTOP = { width: 1366, height: 768 };
const PIXEL_7_DPR = 2.625; // devices['Pixel 7 landscape'].deviceScaleFactor
const SAMPLER_KEY = '__e2eToastSampler';
/** Hạn chống treo từ lúc vào thế giới tới khi mọi toast đã hiện rồi ẩn (2 toast × 5 s nếu xếp hàng). */
const TOASTS_DONE_LIMIT_MS = 90_000;
const STACK_MAX_WIDTH_PX = 420; // A-268
const TOP_MARGIN_PX = 8; // max(8 px, vùng an toàn trên), không có tai thỏ khi giả lập
/** Không được chồng: góc HUD, vùng joystick, nút cảm ứng, khung chat (và mọi nút trong `hud-top-right`). */
const AVOID_IDS = 'hud-top-left hud-minimap hud-map-name hud-instance hud-ping joystick btn-jump btn-menu'.split(' ');

interface ToastBox {
  text: string;
  kind: string;
  box: Box;
}

interface ToastSample {
  frame: number;
  inWorld: boolean;
  toasts: ToastBox[];
  self: Box | null;
  avoid: Array<{ what: string; box: Box }>;
}

interface SamplerState {
  samples: ToastSample[];
  seen: string[];
  last: string[];
  lastInWorld: boolean;
  maxVisible: number;
  coarse: boolean;
  running: boolean;
}

interface SamplerConfig {
  key: string;
  maxSamples: number;
  /** Sprite gốc (0,5; 1): khung 32 px × ART_SCALE 2 (sheet-layout.ts, texture-keys.ts). */
  spriteHalfW: number;
  spriteH: number;
  /** Nameplate (player-view.ts): đáy cách chân 50 px, chữ 12 px viền 3 px; cao lấy rộng tay 20 px. */
  plateOffsetY: number;
  plateFontPx: number;
  plateStroke: number;
  plateH: number;
  marginPx: number;
  avoidIds: string[];
}

const CONFIG: SamplerConfig = {
  key: SAMPLER_KEY,
  maxSamples: 6000,
  spriteHalfW: 32,
  spriteH: 64,
  plateOffsetY: 50,
  plateFontPx: 12,
  plateStroke: 3,
  plateH: 20,
  marginPx: 2,
  avoidIds: [...AVOID_IDS, 'chat', 'chat-toggle', 'chat-peek'],
};

/** Chạy TRONG TRANG (tuần tự hoá bằng toString): không dùng biến ngoài hàm. */
function installToastSampler(cfg: SamplerConfig): void {
  type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null } & Record<string, unknown>;
  const w = window as unknown as DebugWindow;
  const state: SamplerState = {
    samples: [],
    seen: [],
    last: [],
    lastInWorld: false,
    maxVisible: 0,
    coarse: false,
    running: true,
  };
  w[cfg.key] = state;
  let frame = 0;
  let measure: CanvasRenderingContext2D | null = null;
  const boxOf = (el: Element): Box | null => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
  };
  const selfBox = (d: DwDebugSnapshot): Box | null => {
    const host = document.querySelector('[data-testid="game-host"] canvas');
    if (d.self === null || d.map === null || !(d.camera.viewW > 0) || host === null) return null;
    const hr = host.getBoundingClientRect();
    const kx = hr.width / d.camera.viewW;
    const ky = hr.height / d.camera.viewH;
    const { x, y } = d.self.render;
    let left = x - cfg.spriteHalfW;
    let right = x + cfg.spriteHalfW;
    let top = y - cfg.spriteH;
    if (d.self.nameplateVisible) {
      measure ??= document.createElement('canvas').getContext('2d');
      const font = getComputedStyle(document.documentElement).getPropertyValue('--dw-font-ui').trim();
      let half = 80; // không đo được thì lấy rộng tay
      if (measure !== null) {
        measure.font = `${cfg.plateFontPx}px ${font === '' ? 'sans-serif' : font}`;
        half = (measure.measureText(d.self.nameplate).width + cfg.plateStroke) / 2;
      }
      left = Math.min(left, x - half);
      right = Math.max(right, x + half);
      top = Math.min(top, Math.round(y - cfg.plateOffsetY) - cfg.plateH);
    }
    const m = cfg.marginPx;
    return {
      x: hr.left + (left - d.camera.scrollX) * kx - m,
      y: hr.top + (top - d.camera.scrollY) * ky - m,
      width: (right - left) * kx + 2 * m,
      height: (y - top) * ky + 2 * m,
    };
  };
  const avoidBoxes = (): Array<{ what: string; box: Box }> => {
    const out: Array<{ what: string; box: Box }> = [];
    for (const id of cfg.avoidIds) {
      for (const el of Array.from(document.querySelectorAll(`[data-testid="${id}"]`))) {
        const box = boxOf(el);
        if (box !== null) out.push({ what: id, box });
      }
    }
    // Hàng nút góc trên phải: desktop C/M/O, cảm ứng chỉ có nút toàn màn hình.
    for (const el of Array.from(document.querySelectorAll('[data-testid="hud-top-right"] button'))) {
      const box = boxOf(el);
      if (box !== null) out.push({ what: `hud-top-right ${el.getAttribute('data-testid') ?? 'button'}`, box });
    }
    return out;
  };
  const tick = (): void => {
    if (!state.running) return;
    frame += 1;
    const screen = document.querySelector('[data-testid="game-screen"]');
    const els = screen === null ? [] : Array.from(screen.querySelectorAll('[data-testid="system-notice"]'));
    const toasts: ToastBox[] = [];
    for (const el of els) {
      const box = boxOf(el);
      if (box !== null) toasts.push({ text: el.textContent ?? '', kind: el.getAttribute('data-kind') ?? '', box });
    }
    const d = w.__DW_DEBUG__ ?? null;
    const loading = document.querySelector('[data-testid="game-loading"]') !== null;
    const inWorld = d !== null && d.self !== null && d.transition.phase === 'shown' && !loading;
    state.last = toasts.map((t) => t.text);
    state.lastInWorld = inWorld;
    if (toasts.length > 0) {
      state.coarse = matchMedia('(pointer: coarse)').matches;
      state.maxVisible = Math.max(state.maxVisible, toasts.length);
      for (const t of toasts) if (!state.seen.includes(t.text)) state.seen.push(t.text);
      if (state.samples.length < cfg.maxSamples) {
        const self = d === null ? null : selfBox(d);
        state.samples.push({ frame, inWorld, toasts, self, avoid: avoidBoxes() });
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

type Progress = Pick<SamplerState, 'seen' | 'last' | 'lastInWorld'>;

function readProgress(page: Page): Promise<Progress> {
  return page.evaluate((key) => {
    const s = (window as unknown as Record<string, SamplerState | undefined>)[key];
    return { seen: s?.seen ?? [], last: s?.last ?? [], lastInWorld: s?.lastInWorld ?? false };
  }, SAMPLER_KEY);
}

function stopSampler(page: Page): Promise<SamplerState | null> {
  return page.evaluate((key) => {
    const s = (window as unknown as Record<string, SamplerState | undefined>)[key];
    if (s === undefined) return null;
    s.running = false;
    return s;
  }, SAMPLER_KEY);
}

/** Nội dung các toast vào game: `{title}: {body}` của mọi thông báo đang hiệu lực (welcome-notices.ts). */
async function expectedNotices(request: APIRequestContext): Promise<string[]> {
  const status = await getPublicStatus(request);
  const texts = status.announcements.map((a) => `${a.title}: ${a.body}`);
  expect(texts.length, 'seed có 2 thông báo đang hiệu lực').toBeGreaterThanOrEqual(2);
  return texts;
}

/**
 * Chờ tới khi đã thấy mọi thông báo `expected` và không còn toast nào; mỗi tổ hợp toast mới (đang ở thế giới) được
 * chụp màn hình một lần để đính kèm báo cáo.
 */
async function waitToastsDone(page: Page, testInfo: TestInfo, label: string, expected: string[]): Promise<void> {
  const deadline = Date.now() + TOASTS_DONE_LIMIT_MS;
  const shot = new Set<string>();
  for (;;) {
    const p = await readProgress(page);
    const key = p.last.join('\n');
    if (p.last.length > 0 && p.lastInWorld && !shot.has(key)) {
      shot.add(key);
      const path = testInfo.outputPath(`${label}-${shot.size}.png`);
      await page.screenshot({ path });
      await testInfo.attach(`${label}-${shot.size}`, { path, contentType: 'image/png' });
    }
    if (expected.every((t) => p.seen.includes(t)) && p.last.length === 0) return;
    if (Date.now() > deadline) {
      throw new Error(`Hết ${TOASTS_DONE_LIMIT_MS} ms: đã thấy ${JSON.stringify(p.seen)}, đang hiện ${p.last.length}`);
    }
    await page.waitForTimeout(100);
  }
}

const fmt = (b: Box): string => `(${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.width.toFixed(1)}×${b.height.toFixed(1)})`;

/** Mọi lần một toast chồng nhân vật mình hoặc phần tử cần tránh (gộp theo cặp, ghi khung đầu tiên). */
function collisions(samples: readonly ToastSample[]): string[] {
  const found = new Map<string, string>();
  for (const s of samples) {
    for (const t of s.toasts) {
      const hits = s.avoid.filter((a) => overlaps(t.box, a.box));
      if (s.self !== null && overlaps(t.box, s.self)) hits.push({ what: 'nhân vật mình', box: s.self });
      for (const hit of hits) {
        const key = `${t.text.slice(0, 24)} / ${hit.what}`;
        if (!found.has(key)) found.set(key, `khung ${s.frame}: toast ${fmt(t.box)} chồng ${hit.what} ${fmt(hit.box)}`);
      }
    }
  }
  return [...found.values()];
}

async function runEntry(
  page: Page,
  request: APIRequestContext,
  testInfo: TestInfo,
  label: string,
): Promise<SamplerState> {
  await page.addInitScript(installToastSampler, CONFIG);
  const expected = await expectedNotices(request);
  await enterWorld(page, request, { namePrefix: 'Toa' });
  await waitToastsDone(page, testInfo, label, expected);
  const state = await stopSampler(page);
  if (state === null) throw new Error('Bộ lấy mẫu toast không chạy trong trang');
  const inWorld = state.samples.filter((s) => s.inWorld && s.self !== null);
  const { samples, ...summary } = state;
  const first = inWorld[0] ?? null;
  await attachJson(testInfo, `${label}-summary`, { ...summary, samples: samples.length, first });
  for (const text of expected) expect(state.seen, 'chữ toast nguyên văn, đủ cả 2 thông báo').toContain(text);
  // Không kiểm suông: phải có khung toast hiện cùng lúc nhân vật đã vẽ trong thế giới.
  expect(inWorld.length, 'số khung có toast khi nhân vật đã hiện').toBeGreaterThan(0);
  expect(collisions(state.samples), 'toast không chồng nhân vật, HUD, nút cảm ứng, chat').toEqual([]);
  return state;
}

test.describe('toast system-notice ở 740×360 ngang', () => {
  test.use({
    viewport: LOW_LANDSCAPE,
    deviceScaleFactor: PIXEL_7_DPR,
    hasTouch: async ({ browserName }, use) => use(browserName !== 'firefox'),
    isMobile: async ({ browserName }, use) => use(browserName !== 'firefox'),
  });

  test('toast gọn từng cái, không che nhân vật, HUD, joystick, chat', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const state = await runEntry(page, request, testInfo, 'toast-740x360');
    expect(state.maxVisible, 'màn thấp: mỗi lúc tối đa 1 toast').toBe(1);
  });
});

test.describe('toast system-notice ở 1366×768', () => {
  test.use({ viewport: DESKTOP });

  test('bố cục cũ: 2 toast cùng hiện, xếp chồng giữa phía trên', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const state = await runEntry(page, request, testInfo, 'toast-1366x768');
    expect(state.maxVisible, 'màn đủ cao: các toast cùng hiện').toBeGreaterThanOrEqual(2);
    const both = state.samples.find((s) => s.inWorld && s.toasts.length >= 2);
    if (both === undefined) throw new Error('Không có khung nào 2 toast cùng hiện khi đã vào thế giới');
    const [first, second] = both.toasts;
    if (first === undefined || second === undefined) throw new Error('Thiếu toast trong khung mẫu');
    for (const t of both.toasts) {
      expect(Math.abs(t.box.x + t.box.width / 2 - DESKTOP.width / 2), 'toast ở giữa').toBeLessThanOrEqual(1);
      expect(t.box.width, 'dải toast rộng tối đa 420 px').toBeLessThanOrEqual(STACK_MAX_WIDTH_PX);
    }
    expect(first.box.y, 'toast đầu sát mép trên').toBeCloseTo(TOP_MARGIN_PX, 0);
    expect(second.box.y, 'toast sau xếp dưới toast đầu').toBeGreaterThanOrEqual(first.box.y + first.box.height);
  });
});
