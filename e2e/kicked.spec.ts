// E2E bị ngắt (P1-49; NT1-29; AR-16; D-10, D-28; A-312, A-314), chạy trên cả ba trình duyệt.
// - NT1-29: A trong game; context C đăng nhập cùng tài khoản và vào cùng nhân vật → A nhận `kicked LOGGED_IN_ELSEWHERE`
//   (độ trễ từ gói `40/game` của C tới lúc trang A nhận `kicked`, đo bằng mốc Date.now() mỗi trang tự ghi,
//   support/page-socket-log.ts; ≤ 1 s chỉ kiểm ở `pnpm test:perf`, tag `@sla`, QA-P1-12);
//   `kicked-dialog[data-reason=KICKED_ELSEWHERE]`; trong 5 s (đồng hồ trang A) sau `kicked`, A không gửi CONNECT nào;
//   B (quan sát, lấy mẫu mỗi 50 ms) không bao giờ thấy 2 entity cùng nhãn tên; "Về chọn nhân vật" → màn Chọn nhân vật.
// - Vi phạm: 10 event lạ chèn vào chiều trang → server (`ws-control`) → `kicked PROTOCOL_VIOLATION` thật → hộp thoại.
// - Không hoạt động: chèn `kicked IDLE_TIMEOUT` vào trang → client tự đóng socket (`41/game`) → hộp thoại có "Vào lại"
//   → màn Game dựng lại với phiên mới và tới `active`.
// Chữ hộp thoại lấy từ `vi.notice` (không bao giờ hiện `kicked.message`). Vùng đặt: `windy_meadow` x 2350/2650.
import type { Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  installPageSocketOrder,
  labelOf,
  loginAndPlay,
  payloadOf,
  readDebug,
  readPageSocketOrder,
  waitForWorld,
  waitPageFrame,
  waitPageSent,
  type SocketFrame,
  type WorldEntry,
} from './support/game';
import { isRecord } from './support/json';
import { attachJson, startLoadProbe } from './support/machine-load';
import { expectTiming, LIMITS, SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { openSameOrigin, openSecondOrigin, waitForPartner } from './support/two-players';
import { installWsControl } from './support/ws-control';

const MAP = 'windy_meadow';
const PLACE_A = { mapId: MAP, x: 2350, y: 640 } as const;
const PLACE_B = { mapId: MAP, x: 2650, y: 640 } as const;
const NO_RECONNECT_MS = 5_000;
const VIOLATIONS_TO_KICK = 10; // VIOLATION_KICK_COUNT mặc định

test.afterAll(disconnectPlacementClient);

const dialog = (page: Page) => page.getByTestId(TID.kickedDialog);

/** Trong trang B: mỗi 50 ms đếm entity mang nhãn `label`, giữ giá trị lớn nhất. */
async function startLabelWatch(pageB: Page, label: string): Promise<() => Promise<{ max: number; samples: number }>> {
  await pageB.evaluate((l) => {
    type W = Window & {
      __DW_DEBUG__?: { entities: ReadonlyArray<{ name: string }> } | null;
      __e2eLabelWatch?: { max: number; samples: number; timer: number };
    };
    const w = window as W;
    const state = { max: 0, samples: 0, timer: 0 };
    state.timer = window.setInterval(() => {
      const n = (w.__DW_DEBUG__?.entities ?? []).filter((e) => e.name === l).length;
      state.max = Math.max(state.max, n);
      state.samples += 1;
    }, 50);
    w.__e2eLabelWatch = state;
  }, label);
  return () =>
    pageB.evaluate(() => {
      const w = window as Window & { __e2eLabelWatch?: { max: number; samples: number; timer: number } };
      const state = w.__e2eLabelWatch;
      if (state === undefined) return { max: -1, samples: 0 };
      window.clearInterval(state.timer);
      return { max: state.max, samples: state.samples };
    });
}

test(
  'NT1-29: đăng nhập cùng nhân vật ở nơi khác → A bị ngắt (≤ 1 s ở perf), hộp thoại KICKED_ELSEWHERE, không tự nối lại',
  { tag: SLA_TAG },
  async ({ page, browser, request, baseURL }, testInfo) => {
    test.setTimeout(600_000); // hai người vào thế giới + C đăng nhập: trên máy bị bỏ đói CPU quá 360 s (QA-P1-12)
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    const pageC = await (await openSameOrigin(browser, baseURL)).newPage();
    await installPageSocketOrder(page);
    await installPageSocketOrder(pageC);
    const a: WorldEntry = await enterWorld(page, request, { place: PLACE_A, namePrefix: 'KiA' });
    await enterWorld(pageB, request, { place: PLACE_B, namePrefix: 'KiB' });
    const labelA = labelOf(a);
    await waitForPartner(pageB, labelA);
    const stopWatch = await startLabelWatch(pageB, labelA);
    const probe = startLoadProbe();

    await loginAndPlay(pageC, a.account); // cùng tài khoản, cùng (và duy nhất) nhân vật
    await waitPageFrame(page, 'received', 'kicked', 'LOGGED_IN_ELSEWHERE', { timeoutMs: LIMITS.kick.antiHangMs });
    await expect(dialog(page)).toHaveAttribute('data-reason', 'KICKED_ELSEWHERE');
    await expect(page.getByTestId(TID.kickedDialogMessage)).toHaveText(vi.notice.KICKED_ELSEWHERE);
    await expect(page.getByTestId(TID.kickedDialogReenter)).toHaveCount(0);
    // Mốc của từng trang: Date.now() (so giữa hai trang) và performance.now() (cửa sổ 5 s trong trang A).
    const [wallA, wallC, clockA] = [
      await readPageSocketOrder(page, 'wall'),
      await readPageSocketOrder(pageC, 'wall'),
      await readPageSocketOrder(page, 'page'),
    ];
    const isKick = (f: SocketFrame) =>
      f.dir === 'received' && f.event === 'kicked' && isRecord(f.args[0]) && f.args[0].reason === 'LOGGED_IN_ELSEWHERE';
    const kickedWall = wallA.find(isKick);
    // Gói CONNECT cuối cùng của C trước lúc A bị ngắt (máy chủ quá bận có thể từ chối vài lần handshake đầu, A-196).
    const connectC = wallC
      .filter((f) => f.dir === 'sent' && f.type === 'connect' && f.at <= (kickedWall?.at ?? Number.POSITIVE_INFINITY))
      .pop();
    const kickedPage = clockA.find(isKick);
    if (connectC === undefined || kickedWall === undefined || kickedPage === undefined) {
      throw new Error('thiếu gói 40/game của C hoặc kicked của A trong log của trang');
    }
    const kickMs = kickedWall.at - connectC.at;
    await page.waitForFunction((t) => performance.now() >= t, kickedPage.at + NO_RECONNECT_MS, {
      timeout: NO_RECONNECT_MS + WAIT.travelMs,
    });
    const reconnects = (await readPageSocketOrder(page, 'page')).filter(
      (f) => f.dir === 'sent' && f.type === 'connect' && f.at > kickedPage.at,
    );
    const watch = await stopWatch();
    const load = probe.stop();
    await attachJson(testInfo, 'kicked-elsewhere', { kickMs, reconnects: reconnects.length, watch, load });
    await expectTiming(testInfo, 'NT1-29 kết nối thứ hai → kết nối cũ nhận kicked', LIMITS.kick, kickMs, { load });
    expect(reconnects).toEqual([]);
    expect(watch.samples).toBeGreaterThan(0);
    expect(watch.max, 'B không bao giờ thấy 2 entity cùng nhân vật').toBeLessThanOrEqual(1);
    expect((await readDebug(pageC)).connection).toBe('active');

    // Trang A vừa dỡ màn Game sau khi bị ngắt: máy bận có lúc luồng chính bận lâu hơn hạn bấm mặc định.
    await page.getByTestId(TID.kickedDialogBack).click({ timeout: WAIT.travelMs });
    await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();
  },
);

test('Vi phạm giao thức: 10 event lạ → kicked PROTOCOL_VIOLATION thật → hộp thoại KICKED_VIOLATION', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'KiV' });
  await ws.injectToServer('42/game,["bogus:event"]', VIOLATIONS_TO_KICK); // một lượt JS của trang: 10 vi phạm liền
  await waitPageFrame(page, 'received', 'kicked', 'PROTOCOL_VIOLATION', { timeoutMs: WAIT.stateMs });
  await expect(dialog(page)).toHaveAttribute('data-reason', 'KICKED_VIOLATION');
  await expect(page.getByTestId(TID.kickedDialogMessage)).toHaveText(vi.notice.KICKED_VIOLATION);
  const frames = await ws.pageFrames();
  const kicked = frames.find((f) => f.dir === 'received' && f.event === 'kicked');
  const errors = frames.filter((f) => f.dir === 'received' && f.event === 'error').length;
  await attachJson(testInfo, 'violation', { kicked: kicked === undefined ? null : payloadOf(kicked), errors });
  expect(kicked === undefined ? null : payloadOf(kicked).reason).toBe('PROTOCOL_VIOLATION');
  await page.getByTestId(TID.kickedDialogBack).click();
  await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();
});

test('Không hoạt động: kicked IDLE_TIMEOUT → client đóng socket (41/game), hộp thoại có "Vào lại" → phiên mới active', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'KiI' });
  const before = (await ws.pageFrames()).at(-1)?.at ?? -1;
  await ws.injectToPage('42/game,["kicked",{"reason":"IDLE_TIMEOUT","message":"x"}]');
  await expect(dialog(page)).toHaveAttribute('data-reason', 'KICKED_IDLE');
  await expect(page.getByTestId(TID.kickedDialogMessage)).toHaveText(vi.notice.KICKED_IDLE);
  // Gói 41/game client gửi sau `kicked`, trên socket còn mở (readyState 1) → tới được server (socket đi thẳng).
  const bye = await waitPageSent(page, '41/game', { afterT: before, timeoutMs: WAIT.stateMs });
  await page.getByTestId(TID.kickedDialogReenter).click();
  await expect(dialog(page)).toHaveCount(0);
  // Màn Game dựng lại với phiên mới (máy chủ quá bận thì bấm Thử lại như người chơi, support/game.ts waitForWorld).
  const d = await waitForWorld(page, WAIT.enterMs);
  expect(d.session.welcomes).toBeGreaterThanOrEqual(1);
  await attachJson(testInfo, 'idle', { bye, session: d.session });
  expect(bye.rs, 'gói 41/game gửi trên socket đang mở').toBe(1);
  expect(d.session.resumed).toBe(false);
});
