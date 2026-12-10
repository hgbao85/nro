// Bộ ghi và chờ chạy NGAY TRONG TRANG (QA-P1-12): cài trước thao tác, đọc sau. Không lỡ pha ngắn (lớp phủ
// `reconnected` 1,5 s, một cú nhảy) và không phụ thuộc độ trễ giữa Playwright và trang khi máy bận. Mốc thời gian là
// performance.now() của trang. Đọc `window.__DW_DEBUG__` (chỉ có ở dev, D-18, A-229).
import type { Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { sharedGame } from './shared';

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };
type Bag = Record<string, unknown>;

const GROUNDED = sharedGame.EntityFlags.GROUNDED;

/**
 * Cửa sổ quan sát trong trang: chờ tới khi đã qua ít nhất `ms` (đồng hồ trang) VÀ ít nhất `minFrames` lần
 * requestAnimationFrame. Dùng cho phép kiểm "không có gì xảy ra trong lúc đó": trang bị bỏ đói CPU thì cửa sổ tự dài ra
 * cho tới khi trang thật sự chạy đủ số frame.
 */
export async function pageWindow(
  page: Page,
  ms: number,
  minFrames = 10,
): Promise<{ elapsedMs: number; frames: number }> {
  return page.evaluate(
    async ({ ms: wait, minFrames: n }) => {
      const t0 = performance.now();
      let frames = 0;
      while (performance.now() - t0 < wait || frames < n) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        frames += 1;
      }
      return { elapsedMs: performance.now() - t0, frames };
    },
    { ms, minFrames },
  );
}

export interface AttributeChange {
  /** performance.now() của trang. */
  t: number;
  /** Giá trị thuộc tính; `null` khi phần tử không còn (hoặc không có thuộc tính). */
  value: string | null;
}

/**
 * Ghi mọi lần đổi giá trị `attribute` của phần tử `[data-testid=testId]` (kể cả lúc phần tử xuất hiện/biến mất) bằng
 * MutationObserver, từ lúc gọi. `attribute` = '#text' ghi chữ của phần tử. Mục đầu là giá trị lúc cài.
 */
export async function watchAttribute(
  page: Page,
  testId: string,
  attribute: string,
): Promise<{ read(): Promise<AttributeChange[]> }> {
  const key = `__e2eWatch_${testId}_${attribute}`;
  await page.evaluate(
    ({ key: k, testId: id, attribute: attr }) => {
      const log: AttributeChange[] = [];
      const read = (): string | null => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (el === null) return null;
        return attr === '#text' ? (el.textContent ?? '').trim() : el.getAttribute(attr);
      };
      const push = (): void => {
        const value = read();
        if (log.length === 0 || log[log.length - 1]?.value !== value) log.push({ t: performance.now(), value });
      };
      push();
      new MutationObserver(push).observe(document.body, {
        subtree: true,
        childList: true,
        ...(attr === '#text' ? { characterData: true } : { attributes: true, attributeFilter: [attr] }),
      });
      (window as unknown as Bag)[k] = log;
    },
    { key, testId, attribute },
  );
  return {
    read: () =>
      page.evaluate((k) => {
        const log = (window as unknown as Bag)[k];
        return Array.isArray(log) ? (log as AttributeChange[]) : [];
      }, key),
  };
}

/**
 * Trong trang, mỗi frame: khi `self.predicted.x` (hoặc `self.server.x` nếu `source` = 'server': server đã thật sự đưa
 * nhân vật tới đó) vượt qua `x` (`op` '>' sang phải, '<' sang trái) thì phát `keyup` của
 * `code` lên `window` (bàn phím của client nghe `keyup` ở pha capture, keyboard-controls.ts) — nhả phím đúng frame điều
 * kiện đạt, không chờ vòng đi về của Playwright (máy bận có thể trễ vài giây). Phím Playwright vẫn coi là đang giữ;
 * `keyboard.up` sau đó không đổi gì.
 */
export async function releaseKeyWhenX(
  page: Page,
  code: string,
  op: '>' | '<',
  x: number,
  source: 'predicted' | 'server' = 'predicted',
): Promise<void> {
  await page.evaluate(
    ({ code: c, op: o, x: limit, source: src }) => {
      const tick = (): void => {
        const self = (window as DebugWindow).__DW_DEBUG__?.self ?? null;
        const px = (src === 'server' ? self?.server.x : self?.predicted.x) ?? Number.NaN;
        if (o === '>' ? px > limit : px < limit) {
          window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c, bubbles: true }));
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    },
    { code, op, x, source },
  );
}

const JUMP_KEY = '__e2eJump';

interface JumpState {
  y0: number;
  min: number;
  airborne: boolean;
  landed: boolean;
  running: boolean;
}

/**
 * Theo dõi một cú nhảy trong trang, mỗi frame, từ lúc gọi (gọi TRƯỚC khi bấm nhảy): y nhỏ nhất trong
 * `self.recentStepY` (y dự đoán sau mỗi bước 50 ms, A-229, nên không lỡ bước nào dù frame thưa), đã rời đất chưa, đã
 * tiếp đất lại chưa.
 */
export async function trackJump(page: Page): Promise<{
  /** Chờ (trong trang) tới khi đã rời đất rồi tiếp đất lại. */
  landed(timeoutMs: number): Promise<void>;
  /** Dừng; trả y nhỏ nhất đã thấy (đỉnh nhảy = y lúc bắt đầu − giá trị này). */
  stop(): Promise<number>;
}> {
  await page.evaluate(
    ({ key, grounded }) => {
      const w = window as unknown as DebugWindow & Bag;
      const y0 = w.__DW_DEBUG__?.self?.predicted.y ?? Number.NaN;
      const state: JumpState = { y0, min: Number.POSITIVE_INFINITY, airborne: false, landed: false, running: true };
      w[key] = state;
      const tick = (): void => {
        if (!state.running) return;
        const self = w.__DW_DEBUG__?.self ?? null;
        if (self !== null) {
          for (const y of self.recentStepY) if (y < state.min) state.min = y;
          const onGround = (self.flags & grounded) !== 0;
          if (!onGround || state.min < state.y0 - 10) state.airborne = true;
          if (state.airborne && onGround) state.landed = true;
        }
        requestAnimationFrame(tick);
      };
      tick();
    },
    { key: JUMP_KEY, grounded: GROUNDED },
  );
  return {
    landed: async (timeoutMs) => {
      await page.waitForFunction(
        (key) => ((window as unknown as Bag)[key] as JumpState | undefined)?.landed === true,
        JUMP_KEY,
        { polling: 'raf', timeout: timeoutMs },
      );
    },
    stop: () =>
      page.evaluate((key) => {
        const w = window as unknown as DebugWindow & Bag;
        const state = w[key] as JumpState | undefined;
        if (state === undefined) return Number.NaN;
        state.running = false;
        for (const y of w.__DW_DEBUG__?.self?.recentStepY ?? []) if (y < state.min) state.min = y;
        return state.min;
      }, JUMP_KEY),
  };
}

export interface XRange {
  min: number;
  max: number;
  frames: number;
  elapsedMs: number;
}

/**
 * Trong cửa sổ quan sát (≥ `ms` và ≥ `minFrames` frame của trang), x nhỏ nhất/lớn nhất của nhân vật mình: `predicted`
 * (dự đoán ở client) hoặc `server` (mẫu server mới nhất).
 */
export async function observeSelfX(
  page: Page,
  which: 'predicted' | 'server',
  ms: number,
  minFrames = 10,
): Promise<XRange> {
  return page.evaluate(
    async ({ which: w, ms: wait, minFrames: n }) => {
      const read = (): number => {
        const self = (window as DebugWindow).__DW_DEBUG__?.self ?? null;
        if (self === null) return Number.NaN;
        return w === 'predicted' ? self.predicted.x : self.server.x;
      };
      const t0 = performance.now();
      let frames = 0;
      let min = read();
      let max = min;
      while (performance.now() - t0 < wait || frames < n) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        frames += 1;
        const x = read();
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
      return { min, max, frames, elapsedMs: performance.now() - t0 };
    },
    { which, ms, minFrames },
  );
}

const KEY_LOG = '__e2eKeyLog';

export interface KeyLogEntry {
  type: 'keydown' | 'keyup';
  code: string;
  prevented: boolean;
  t: number;
}

/**
 * Ghi mọi `keydown`/`keyup` mà trang nhận (listener ở pha bubble của `window`, chạy sau listener capture của client
 * nên thấy được `defaultPrevented`). Dùng để biết trang ĐÃ xử lý phím Playwright gửi tới chưa.
 */
export interface KeyLog {
  read(): Promise<KeyLogEntry[]>;
  /** Số sự kiện `type` của `code` trang đã nhận (đọc TRƯỚC khi bấm, rồi chờ `count + 1`). */
  count(type: KeyLogEntry['type'], code: string): Promise<number>;
  /** Chờ (trong trang) tới khi có ≥ `count` sự kiện `type` của `code`. */
  waitFor(type: KeyLogEntry['type'], code: string, count: number, timeoutMs?: number): Promise<void>;
}

export async function installKeyLog(page: Page): Promise<KeyLog> {
  await page.evaluate((key) => {
    const w = window as unknown as Bag;
    if (Array.isArray(w[key])) return;
    const log: KeyLogEntry[] = [];
    w[key] = log;
    for (const type of ['keydown', 'keyup'] as const) {
      window.addEventListener(type, (e) =>
        log.push({ type, code: e.code, prevented: e.defaultPrevented, t: performance.now() }),
      );
    }
  }, KEY_LOG);
  return {
    read: () =>
      page.evaluate((key) => {
        const log = (window as unknown as Bag)[key];
        return Array.isArray(log) ? (log as KeyLogEntry[]) : [];
      }, KEY_LOG),
    count: async (type, code) =>
      page.evaluate(
        ({ key, type: ty, code: c }) => {
          const log = (window as unknown as Bag)[key];
          return Array.isArray(log) ? (log as KeyLogEntry[]).filter((e) => e.type === ty && e.code === c).length : 0;
        },
        { key: KEY_LOG, type, code },
      ),
    waitFor: async (type, code, count, timeoutMs = 30_000) => {
      await page.waitForFunction(
        ({ key, type: ty, code: c, count: n }) => {
          const log = (window as unknown as Bag)[key];
          return Array.isArray(log) && (log as KeyLogEntry[]).filter((e) => e.type === ty && e.code === c).length >= n;
        },
        { key: KEY_LOG, type, code, count },
        { polling: 'raf', timeout: timeoutMs },
      );
    },
  };
}
