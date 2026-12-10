// Helper vào thế giới cho spec E2E (A-314): tạo tài khoản + nhân vật qua API, (tuỳ chọn) đặt vị trí trong DB test
// khi nhân vật còn offline, đăng nhập qua UI, bấm `char-play`, chờ fade-in đầu tiên xong và socket ở trạng thái
// `active` (gate D-29 đã mở). Đọc `window.__DW_DEBUG__` (chỉ có ở dev, D-18, A-229, A-315) với kiểu của client; từ M4
// `entities[].x/y` là vị trí đã nội suy đang vẽ, `serverX/Y` là mẫu server mới nhất.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { DwDebugEntity, DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { createCharacterViaApi, registerViaApi, type CreatedCharacter } from './api';
import { BUSY_RETRIES, BUSY_SERVER_TEXTS, noteBusyRetry } from './busy';
import { placeCharacter, type CharacterPlacement } from './db';
import { sharedGame } from './shared';
import { WAIT } from './sla';
import { TID } from './test-ids';
import { APP_READY_TIMEOUT_MS, expectCharacterList, gotoLogin, loginViaUi } from './ui';
import { characterName, newAccount, type TestAccount } from './unique';

export { setStatsInPage, type DomWatch, type SetStatsResult } from './dev-stats';
export {
  installDisconnectMark,
  installPageSocketOrder,
  pageLogLength,
  readDisconnectMark,
  readPageLogEntries,
  readPageSocketOrder,
  waitPageFrame,
  waitPageSent,
} from './page-socket-log';
export {
  despawnEids,
  payloadOf,
  recordSocketFrames,
  spawnedEntities,
  type SocketFrame,
  type SocketFrameLog,
} from './socket-frames';
export type { DwDebugEntity, DwDebugSnapshot };

export interface EnterWorldOptions {
  /** Đặt vị trí trong DB test trước `char-play` (nhân vật còn offline). */
  place?: CharacterPlacement;
  /** Tiền tố tên nhân vật (1–4 chữ cái), mặc định "Wld". */
  namePrefix?: string;
  /** Hạn từ lúc bấm `char-play` tới khi vào thế giới, mặc định `WAIT.enterMs`. */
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

/**
 * Entity người chơi khác có đúng nhãn tên `label` (tên nhân vật của chính spec, A-347); `undefined` nếu không có.
 * Mọi kiểm về người chơi khác lọc theo nhãn hoặc eid của spec, không đếm tổng (spec khác chạy song song cùng khu).
 */
export function entityByName(frame: DwDebugSnapshot, label: string): DwDebugEntity | undefined {
  return frame.entities.find((e) => e.name === label);
}

/** Số entity mang nhãn `label` (kiểm "không bao giờ có 2 entity cùng nhân vật", NT1-29). */
export function countLabelled(frame: DwDebugSnapshot, label: string): number {
  return frame.entities.filter((e) => e.name === label).length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Đọc `__DW_DEBUG__` lặp lại tới khi `predicate` đúng; hết hạn thì ném lỗi kèm khung cuối. */
export async function waitForDebug(
  page: Page,
  predicate: (frame: DwDebugSnapshot) => boolean,
  what: string,
  timeoutMs: number = WAIT.stateMs,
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

/**
 * Chờ vào thế giới. Khung lỗi `game-error` hiện ra: nếu là lỗi máy chủ bận (client đã tự thử 5 lần handshake, mỗi lần
 * quá hạn 8 s khi máy bị bỏ đói CPU) thì bấm `game-retry` như người chơi, tối đa `BUSY_RETRIES` lần, và ghi chú thích
 * `busy-retry` vào báo cáo; lỗi khác (hoặc hết lượt thử) thì ném lỗi ngay kèm nội dung.
 */
export async function waitForWorld(
  page: Page,
  timeoutMs: number,
  problems: readonly string[] = [],
): Promise<DwDebugSnapshot> {
  let deadline = Date.now() + timeoutMs;
  let retries = 0;
  for (;;) {
    const error = page.getByTestId(TID.gameErrorMessage);
    if ((await error.count()) > 0) {
      const text = (await error.first().innerText()).trim();
      if (!BUSY_SERVER_TEXTS.includes(text) || retries >= BUSY_RETRIES) {
        throw new Error(`Màn Game báo lỗi: ${text}${retries > 0 ? ` (sau ${retries} lần thử lại)` : ''}`);
      }
      retries += 1;
      noteBusyRetry(`vào thế giới: "${text}", thử lại lần ${retries}`);
      await page.getByTestId(TID.gameRetry).click();
      await expect(error).toHaveCount(0);
      deadline = Date.now() + timeoutMs;
      continue;
    }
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
  const token = await registerViaApi(request, account);
  const character = await createCharacterViaApi(request, token, characterName(options.namePrefix ?? 'Wld'));
  if (options.place !== undefined) await placeCharacter(character.id, options.place);
  await gotoLogin(page);
  await loginViaUi(page, account);
  await expectCharacterList(page, 1);
  const play = page.getByTestId(TID.charPlay);
  await expect(play).toBeEnabled();
  const startedAt = Date.now();
  await play.click();
  await expect(page.getByTestId(TID.gameScreen)).toBeVisible({ timeout: WAIT.stateMs });
  await waitForWorld(page, options.enterTimeoutMs ?? WAIT.enterMs, problems);
  return { account, token, character, enterMs: Date.now() - startedAt };
}

/** Nhãn tên nhân vật của một lượt vào thế giới (lọc người chơi khác theo nhãn của chính spec, A-347). */
export function labelOf(entry: Pick<WorldEntry, 'character'>): string {
  return entry.character.name;
}

/** Đang ở màn Chọn nhân vật (có sẵn nhân vật): bấm `char-play`, chờ vào thế giới; trả thời gian vào (ms). */
export async function playFromCharacterSelect(page: Page, enterTimeoutMs: number = WAIT.enterMs): Promise<number> {
  const problems = collectPageProblems(page);
  const play = page.getByTestId(TID.charPlay);
  await expect(play).toBeEnabled({ timeout: APP_READY_TIMEOUT_MS }); // cũng dùng ngay sau khi tải lại trang
  const startedAt = Date.now();
  await play.click();
  await expect(page.getByTestId(TID.gameScreen)).toBeVisible({ timeout: WAIT.stateMs });
  await waitForWorld(page, enterTimeoutMs, problems);
  return Date.now() - startedAt;
}

/** Đăng nhập lại bằng `account` (tài khoản đã có nhân vật) qua UI rồi vào thế giới với nhân vật đầu tiên. */
export async function loginAndPlay(
  page: Page,
  account: TestAccount,
  enterTimeoutMs: number = WAIT.enterMs,
): Promise<number> {
  await gotoLogin(page);
  await loginViaUi(page, account);
  await expect(page.getByTestId(TID.charListItem).first()).toBeVisible({ timeout: WAIT.stateMs });
  return playFromCharacterSelect(page, enterTimeoutMs);
}

/** Chờ nhân vật mình đứng yên trên đất và dự đoán khớp server (trước khi ghi vị trí để so sau khi thoát/nối lại). */
export async function waitStanding(
  page: Page,
  timeoutMs: number = WAIT.stateMs,
): Promise<NonNullable<DwDebugSnapshot['self']>> {
  const frame = await waitForDebug(
    page,
    (d) => {
      const self = d.self;
      if (self === null || d.connection !== 'active') return false;
      const grounded = (self.flags & sharedGame.EntityFlags.GROUNDED) !== 0;
      return (
        grounded &&
        Math.abs(self.predicted.x - self.server.x) < 0.01 &&
        Math.abs(self.predicted.y - self.server.y) < 0.01
      );
    },
    'nhân vật đứng yên trên đất, dự đoán khớp server',
    timeoutMs,
  );
  return selfOf(frame);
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
