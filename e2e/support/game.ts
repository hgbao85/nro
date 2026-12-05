// Helper vào thế giới cho spec E2E của M3 (T4): tạo tài khoản + nhân vật qua API, (tuỳ chọn) đặt vị trí trong DB test
// khi nhân vật còn offline, đăng nhập qua UI, bấm `char-play`, chờ fade-in đầu tiên xong và socket ở trạng thái
// `active` (gate D-29 đã mở). Đọc `window.__DW_DEBUG__` (chỉ có ở dev, D-18, A-229) với kiểu của client.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { createCharacterViaApi, registerViaApi, type CreatedCharacter } from './api';
import { placeCharacter, type CharacterPlacement } from './db';
import { TID } from './test-ids';
import { expectCharacterList, gotoLogin, loginViaUi } from './ui';
import { characterName, newAccount, type TestAccount } from './unique';

export { setStatsInPage, type DomWatch, type SetStatsResult } from './dev-stats';
export {
  installPageSocketOrder,
  payloadOf,
  readPageSocketOrder,
  recordSocketFrames,
  type SocketFrame,
  type SocketFrameLog,
} from './socket-frames';
export type { DwDebugSnapshot };

export interface EnterWorldOptions {
  /** Đặt vị trí trong DB test trước `char-play` (nhân vật còn offline). */
  place?: CharacterPlacement;
  /** Tiền tố tên nhân vật (1–4 chữ cái), mặc định "Wld". */
  namePrefix?: string;
  /** Hạn từ lúc bấm `char-play` tới khi vào thế giới, mặc định 45 s. */
  enterTimeoutMs?: number;
}

export interface WorldEntry {
  account: TestAccount;
  /** Access token của phiên tạo bằng API (Bearer cho công cụ dev). */
  token: string;
  character: CreatedCharacter;
  /** Thời gian từ lúc bấm `char-play` tới khi vào thế giới (ms, đồng hồ của tiến trình test). */
  enterMs: number;
}

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

/** Hạn của request API khi chuẩn bị dữ liệu: máy chạy cảnh game có thể bận 100 % CPU. */
const API_TIMEOUT_MS = 45_000;

/** Khung debug mới nhất, `null` khi game chưa cài (chưa vào màn Game, hoặc bản production). */
export function readDebugOrNull(page: Page): Promise<DwDebugSnapshot | null> {
  return page.evaluate(() => (window as DebugWindow).__DW_DEBUG__ ?? null);
}

export async function readDebug(page: Page): Promise<DwDebugSnapshot> {
  const frame = await readDebugOrNull(page);
  if (frame === null) throw new Error('window.__DW_DEBUG__ chưa có (client không ở dev hoặc chưa vào màn Game)');
  return frame;
}

/** `self` của khung debug, ném lỗi nếu chưa có (map chưa dựng). */
export function selfOf(frame: DwDebugSnapshot): NonNullable<DwDebugSnapshot['self']> {
  if (frame.self === null) throw new Error('__DW_DEBUG__.self đang null (map chưa dựng xong)');
  return frame.self;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Đọc `__DW_DEBUG__` lặp lại tới khi `predicate` đúng; hết hạn thì ném lỗi kèm khung cuối. */
export async function waitForDebug(
  page: Page,
  predicate: (frame: DwDebugSnapshot) => boolean,
  what: string,
  timeoutMs = 10_000,
): Promise<DwDebugSnapshot> {
  const deadline = Date.now() + timeoutMs;
  let last: DwDebugSnapshot | null = null;
  for (;;) {
    last = await readDebugOrNull(page);
    if (last !== null && predicate(last)) return last;
    if (Date.now() > deadline) {
      const summary = last === null ? 'null' : JSON.stringify({ map: last.map, transition: last.transition });
      throw new Error(`Hết ${timeoutMs} ms mà chưa thấy: ${what}. Khung cuối: ${summary}`);
    }
    await sleep(50);
  }
}

/** Đang ở thế giới: socket `active`, fade-in xong, map đã dựng, có `self`. */
export function isInWorld(frame: DwDebugSnapshot): boolean {
  return (
    frame.connection === 'active' && frame.transition.phase === 'shown' && frame.map !== null && frame.self !== null
  );
}

/** Ghi lỗi JS và console error/warning của trang (đính vào thông báo khi không vào được thế giới). */
export function collectPageProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`${msg.type()}: ${msg.text()}`);
  });
  return problems;
}

/** Chờ vào thế giới; khung lỗi `game-error` hiện ra thì ném lỗi ngay kèm nội dung. */
export async function waitForWorld(
  page: Page,
  timeoutMs: number,
  problems: readonly string[] = [],
): Promise<DwDebugSnapshot> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const error = page.getByTestId(TID.gameErrorMessage);
    if ((await error.count()) > 0) throw new Error(`Màn Game báo lỗi: ${await error.first().innerText()}`);
    const frame = await readDebugOrNull(page);
    const loading = await page.getByTestId(TID.gameLoading).count();
    if (frame !== null && isInWorld(frame) && loading === 0) return frame;
    if (Date.now() > deadline) {
      // tick/fps đổi giữa các khung nghĩa là vòng lặp Phaser vẫn chạy (khung debug ghi mỗi frame).
      const summary =
        frame === null
          ? 'null'
          : JSON.stringify({ c: frame.connection, t: frame.transition, tick: frame.tick, fps: frame.fps });
      const tail = problems.slice(-10).join(' | ');
      throw new Error(`Hết ${timeoutMs} ms mà chưa vào được thế giới. Khung cuối: ${summary}. Trang: ${tail}`);
    }
    await sleep(100);
  }
}

/**
 * Tài khoản mới + một nhân vật (qua API), đặt vị trí nếu có, đăng nhập qua UI, bấm `char-play`, chờ vào thế giới.
 * Gọi `recordSocketFrames(page)` TRƯỚC hàm này nếu spec cần frame của lần vào map đầu tiên.
 */
export async function enterWorld(
  page: Page,
  request: APIRequestContext,
  options: EnterWorldOptions = {},
): Promise<WorldEntry> {
  const problems = collectPageProblems(page);
  const account = newAccount();
  const token = await registerViaApi(request, account, API_TIMEOUT_MS);
  const character = await createCharacterViaApi(request, token, characterName(options.namePrefix ?? 'Wld'));
  if (options.place !== undefined) await placeCharacter(character.id, options.place);
  await gotoLogin(page);
  await loginViaUi(page, account);
  await expectCharacterList(page, 1);
  const play = page.getByTestId(TID.charPlay);
  await expect(play).toBeEnabled();
  const startedAt = Date.now();
  await play.click();
  await expect(page.getByTestId(TID.gameScreen)).toBeVisible();
  await waitForWorld(page, options.enterTimeoutMs ?? 45_000, problems);
  return { account, token, character, enterMs: Date.now() - startedAt };
}

const MIN_STEP_Y_KEY = '__e2eMinStepY';

/**
 * Theo dõi trong trang, mỗi frame, y nhỏ nhất trong `__DW_DEBUG__.self.recentStepY` (A-229) kể từ lúc gọi. Không phụ
 * thuộc độ trễ của các lần đọc từ Playwright (máy bận có thể chậm hơn 64 bước = 3,2 s giữa hai lần đọc).
 */
export async function trackMinStepY(page: Page): Promise<{ stop(): Promise<number> }> {
  await page.evaluate((key) => {
    const w = window as unknown as Record<string, unknown> & DebugWindow;
    const state = { min: Number.POSITIVE_INFINITY, running: true };
    w[key] = state;
    const tick = (): void => {
      if (!state.running) return;
      for (const y of w.__DW_DEBUG__?.self?.recentStepY ?? []) if (y < state.min) state.min = y;
      requestAnimationFrame(tick);
    };
    tick();
  }, MIN_STEP_Y_KEY);
  return {
    stop: () =>
      page.evaluate((key) => {
        const w = window as unknown as Record<string, { min: number; running: boolean } | undefined> & DebugWindow;
        const state = w[key];
        if (state === undefined) return Number.NaN;
        state.running = false;
        for (const y of w.__DW_DEBUG__?.self?.recentStepY ?? []) if (y < state.min) state.min = y;
        return state.min;
      }, MIN_STEP_Y_KEY),
  };
}

/** Giữ phím (theo `KeyboardEvent.code`, ví dụ `KeyD`, `Space`, `ShiftLeft`) trong `ms` rồi nhả. */
export async function holdKey(page: Page, code: string, ms: number): Promise<void> {
  await page.keyboard.down(code);
  try {
    await page.waitForTimeout(ms);
  } finally {
    await page.keyboard.up(code);
  }
}

/** Giữ nhiều phím cùng lúc (nhấn theo thứ tự, nhả ngược lại). */
export async function holdKeys(page: Page, codes: readonly string[], ms: number): Promise<void> {
  const pressed: string[] = [];
  try {
    for (const code of codes) {
      await page.keyboard.down(code);
      pressed.push(code);
    }
    await page.waitForTimeout(ms);
  } finally {
    for (const code of pressed.reverse()) await page.keyboard.up(code);
  }
}

/** Số khu `n` của `instanceId` dạng `'{mapId}:{n}'` (PROTOCOL.md mục 5.3). */
export function instanceNoOf(instanceId: string): number {
  const n = Number(instanceId.slice(instanceId.lastIndexOf(':') + 1));
  if (!Number.isInteger(n) || n < 1) throw new Error(`instanceId không hợp lệ: ${instanceId}`);
  return n;
}
