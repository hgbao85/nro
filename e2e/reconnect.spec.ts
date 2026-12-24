// E2E mất kết nối và nối lại (P1-34, P1-49; NT1-30, NT1-51 (b)(c); D-10, D-26; AR-16; A-311, A-314), cả ba trình
// duyệt. Cắt transport bằng `ws-control` (server thấy `transport close`); các lần nối lại bị GIỮ (engine không mở) tới
// lúc thả; theo D-55 mỗi lần theo mốc bị client bỏ sau hạn mở 3 s và lần kế bắt đầu ngay, cũng bị giữ. Lớp phủ và cờ
// LINKDEAD ghi NGAY TRONG TRANG từ trước lúc cắt (support/page-watch.ts).
// - NT1-30 mạng treo (`DW_REPEAT`): giữ + cắt + `setOffline` 5 s → `resumed: true`, `map:enter` 'resume', spawn =
//   `self.server` (≤ 1 px); lớp phủ `reconnecting` → `reconnected` → ẩn; B thấy cờ LINKDEAD trên A. Ca mạng rớt hẳn
//   (mọi lần thử bị từ chối ngay, đi qua lịch D-55 thật) ở network-cut.spec.ts (QA-P1-16). Làm lại lượt theo quy tắc
//   ở support/reconnect-round.ts: welcome muộn mà không resume, hay mất kết nối lần nữa trước khi lớp phủ ẩn, khi ping
//   trước lượt bình thường là lỗi; lượt bị làm lại đính kèm JSON `resume-5s-redo-<lượt>`. Ở gate test này chạy riêng 1
//   worker sau pha song song (playwright.gate.config.ts, A-387).
// - NT1-51 (c) (`DW_REPEAT`): giữ 14 s theo đồng hồ trang (quá grace 10 s) → `resumed === false`, lệch ≤ 32 px. Cả 4
//   lần theo mốc đã bị bỏ trước lúc thả (lần cuối lúc 13–13,5 s), nên lần nối được là lần đầu sau các mốc, 25–28,5 s
//   sau khi cắt (khoảng 11–14,5 s sau khi thả), không phải lúc thả.
// - Server khởi động lại: chèn `kicked SERVER_SHUTDOWN` rồi cắt → lớp phủ `server-restart`, tự nối lại.
// - Refresh 503: lần nối lại nhận `AUTH_EXPIRED` giả, refresh 503 → lớp phủ giữ ≥ 6 s, không CONNECT, không đăng xuất.
// - QA-P1-14 (support/slow-refresh.ts): refresh trả lời sau 20 s → đúng 1 POST, không `game-error`, vào lại game,
//   nối lại lần nữa vẫn được; phản hồi mất sau khi server đã xoay → về Đăng nhập "phiên đã kết thúc", không
//   "máy chủ gặp sự cố".
// - NT1-51 (b) (`DW_REPEAT`): đóng tab (support/close-tab.ts) → B nhận despawn (≤ 1 s ở perf); vào lại lệch ≤ 32 px.
// Vùng đặt: `windy_meadow` x 2400 (A) / 2700 (B), nền phẳng.
import type { Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  installDisconnectMark,
  installPageSocketOrder,
  labelOf,
  playFromCharacterSelect,
  readDebug,
  recordSocketFrames,
  waitForDebug,
  waitStanding,
} from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { noteBusyRetry, waitReconnected, waitServerResponsive } from './support/busy';
import { CLOSE_DESPAWN_MS, closeTab, expectCloseTabDespawn, readCloseTab, watchCloseTab } from './support/close-tab';
import { watchAttribute } from './support/page-watch';
import {
  expectOverlayHidden,
  sequenceOf,
  spawnOffset,
  untilPageTime,
  waitConnectionSettled,
  watchEntityFlag,
} from './support/reconnect-support';
import { redoReason, redropRedoReason, roundFacts } from './support/reconnect-round';
import { repeatSuffixes } from './support/repeat';
import { sharedGame, sharedNet } from './support/shared';
import { SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { openSecondOrigin, waitDespawnOf, waitForPartner, waitSpawnOf } from './support/two-players';
import { openApp } from './support/ui';
import { delayRefresh, loseFirstRefreshResponse } from './support/slow-refresh';
import { installWsControl } from './support/ws-control';

const { EntityFlags } = sharedGame;
const { RECONNECT_GRACE_MS } = sharedNet;
const MAP = 'windy_meadow';
const PLACE_A = { mapId: MAP, x: 2400, y: 640 } as const;
const PLACE_B = { mapId: MAP, x: 2700, y: 640 } as const;
const OUTAGE_MS = 5_000; // NT1-30: cắt mạng 5 s (độ dài kịch bản, không phải ngưỡng đo)
// NT1-51 (c): giữ quá grace 10 s, tính từ lúc trang đóng socket (đồng hồ trang); thêm 4 s vì server bị bỏ đói CPU
// nhận `transport close` và gỡ entity hết hạn muộn (tick bị bỏ), còn entity trong RAM thì lần nối lại vẫn resume.
// Đây là thời gian giữ, không phải độ dài mất kết nối: theo D-55 lần nối được bắt đầu 25–28,5 s sau khi cắt.
const BEYOND_GRACE_MS = 14_000;
const OVERLAY_HOLD_MS = 6_000;
const RESUME_EXACT_PX = 1;
const NT1_30_ATTEMPTS = 5; // NT1-30: số lượt tối đa khi được làm lại (support/reconnect-round.ts, A-349)
const CALM_PING_MS = 500; // trước mỗi lượt NT1-30 chờ một lúc ping ≤ 500 ms (tối đa WAIT.travelMs)
const RELOAD_MAX_PX = 32; // NT1-51: ≤ 1 tile
const SLOW_REFRESH_MS = 20_000; // QA-P1-14: > REQUEST_TIMEOUT_MS 15 s mà client cũ dùng để huỷ refresh

test.afterAll(disconnectPlacementClient);

const overlay = (page: Page) => page.getByTestId(TID.reconnectOverlay);

for (const suffix of repeatSuffixes()) {
  test(`NT1-30 mạng treo: lần nối lại bị giữ ở CONNECTING 5 s → resumed, giữ đúng vị trí; lớp phủ; B thấy LINKDEAD${suffix}`, async ({
    page,
    context,
    browser,
    request,
    baseURL,
  }, testInfo) => {
    test.setTimeout(900_000);
    const ws = await installWsControl(page);
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    const a = await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcA' });
    await enterWorld(pageB, request, { place: PLACE_B, namePrefix: 'RcB' });
    await waitForPartner(pageB, labelOf(a));
    // Làm lại kịch bản (tối đa NT1_30_ATTEMPTS lượt) chỉ theo quy tắc của support/reconnect-round.ts (QA-P1-16).
    for (let attempt = 1; ; attempt += 1) {
      const pre = (await waitStanding(page)).server;
      const calmPingMs = await waitServerResponsive(page, CALM_PING_MS, WAIT.travelMs);
      await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
      const welcomes = (await readDebug(page)).session.welcomes;
      const states = await watchAttribute(page, TID.reconnectOverlay, 'data-state');
      const linkdead = await watchEntityFlag(pageB, labelOf(a), EntityFlags.LINKDEAD);
      const probe = startLoadProbe();

      ws.hold();
      const cut = await ws.cut();
      await context.setOffline(true);
      await expect(overlay(page)).toHaveAttribute('data-state', 'reconnecting', { timeout: WAIT.stateMs });
      await expect(page.getByTestId(TID.reconnectOverlayMessage)).toHaveText(vi.reconnect.lost);
      // Độ dài mất mạng của kịch bản, tính từ lúc trang đóng socket (đồng hồ trang, < grace 10 s).
      await untilPageTime(page, cut.pageAt + OUTAGE_MS, WAIT.travelMs);
      const linkdeadSeen = await linkdead.seen();
      await context.setOffline(false);
      ws.release();
      const { frame: d, busyRetries } = await waitReconnected(page, welcomes, WAIT.enterMs);
      const facts = roundFacts(await ws.pageFrames(), cut.pageAt, busyRetries);
      const calm = { pingMs: calmPingMs, limitMs: CALM_PING_MS };
      const base = { attempt, calmPingMs, facts, pre, session: d.session, linkdeadSeen, cut, polling: ws.polling };
      const redo = redoReason(facts, calm, true);
      if (redo !== null && attempt < NT1_30_ATTEMPTS) {
        noteBusyRetry(`NT1-30 mạng treo, lượt ${attempt}: ${redo}, làm lại`);
        await attachJson(testInfo, `resume-5s-redo-${attempt}`, { ...base, redo, load: probe.stop() });
        continue;
      }
      await expectOverlayHidden(page, TID.reconnectOverlay, states, WAIT.stateMs);
      const load = probe.stop();
      const sequence = sequenceOf(await states.read());
      const offPx = spawnOffset(d, pre);
      // Mất kết nối thêm một lần trước khi lớp phủ ẩn: chỉ làm lại khi ping trước lượt chưa lần nào ổn
      // (support/reconnect-round.ts `redropRedoReason`); ping bình thường thì phép kiểm chuỗi lớp phủ quyết định.
      const redrop = redropRedoReason(facts, calm, sequence);
      if (redrop !== null && attempt < NT1_30_ATTEMPTS) {
        noteBusyRetry(`NT1-30 mạng treo, lượt ${attempt}: ${redrop}, làm lại`);
        await attachJson(testInfo, `resume-5s-redo-${attempt}`, {
          ...base,
          redo: redrop,
          offPx,
          overlaySequence: sequence,
          load,
        });
        continue;
      }
      await attachJson(testInfo, 'resume-5s', { ...base, offPx, overlaySequence: sequence, load });
      expect(facts.busy, 'server từ chối mọi lượt nối lại vì bận').toBe(0);
      expect(
        facts.resumed,
        `welcome đầu tiên sau lúc cắt resume (tới sau ${Math.round(facts.welcomeAfterMs)} ms)`,
      ).toBe(true);
      expect(facts.welcomeAfterMs, 'welcome tới trước grace tính từ lúc cắt (đồng hồ trang)').toBeLessThan(
        RECONNECT_GRACE_MS,
      );
      expect(d.session.resumed).toBe(true);
      expect(d.session.enter?.reason).toBe('resume');
      expect(offPx).toBeLessThanOrEqual(RESUME_EXACT_PX);
      // Chỉ xét chuỗi của lần mất mạng này; lần mất kết nối khác về sau (máy bận) không thuộc kịch bản.
      expect(sequence.slice(0, 4), 'lớp phủ: ẩn → reconnecting → reconnected → ẩn').toEqual([
        null,
        'reconnecting',
        'reconnected',
        null,
      ]);
      expect(linkdeadSeen, 'B thấy cờ LINKDEAD trong lúc A mất kết nối').toBe(true);
      return;
    }
  });

  test(`NT1-51 (c): mất kết nối quá grace (giữ 14 s, nối lại ở lần thử sau các mốc) → nạp từ DB, lệch ≤ 32 px${suffix}`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(420_000);
    const ws = await installWsControl(page);
    await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcG' });
    const pre = (await waitStanding(page)).server;
    const welcomes = (await readDebug(page)).session.welcomes;
    ws.hold();
    const cut = await ws.cut();
    await expect(overlay(page)).toHaveAttribute('data-state', 'reconnecting', { timeout: WAIT.stateMs });
    await untilPageTime(page, cut.pageAt + BEYOND_GRACE_MS, BEYOND_GRACE_MS + WAIT.travelMs); // thời gian giữ (> grace), đồng hồ trang
    ws.release();
    const releasedMs = Date.now() - cut.at; // mốc tính từ lúc cắt, Date.now() của tiến trình test
    const { frame: d } = await waitReconnected(page, welcomes, WAIT.enterMs);
    const welcomeMs = Date.now() - cut.at; // theo D-55 khoảng 25–28,5 s (lần đầu sau các mốc), không phải lúc thả
    const offPx = spawnOffset(d, pre);
    await attachJson(testInfo, 'resume-after-grace', { pre, session: d.session, offPx, releasedMs, welcomeMs });
    expect(d.session.resumed).toBe(false);
    expect(d.session.enter?.mapId).toBe(MAP);
    expect(offPx).toBeLessThanOrEqual(RELOAD_MAX_PX);
  });
}

test('Server khởi động lại: kicked SERVER_SHUTDOWN rồi mất transport → lớp phủ "máy chủ khởi động lại", tự nối lại', async ({
  page,
  request,
}) => {
  test.setTimeout(420_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcS' });
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const welcomes = (await readDebug(page)).session.welcomes;
  // Nguyên nhân và chữ của lớp phủ ghi trong trang: lần nối lại bị giữ quá 12 s thì client chuyển sang "mất mạng".
  const causes = await watchAttribute(page, TID.reconnectOverlay, 'data-cause');
  const texts = await watchAttribute(page, TID.reconnectOverlayMessage, '#text');
  await ws.injectToPage('42/game,["kicked",{"reason":"SERVER_SHUTDOWN","message":"x"}]');
  ws.hold();
  await ws.cut();
  const first = async (w: typeof causes) => (await w.read()).find((c) => c.value !== null)?.value ?? null;
  await expect.poll(() => first(causes), { timeout: WAIT.stateMs }).toBe('server-restart');
  await expect.poll(() => first(texts), { timeout: WAIT.stateMs }).toBe(vi.reconnect.serverRestart);
  await expect(page.getByTestId(TID.kickedDialog)).toHaveCount(0);
  ws.release();
  await waitReconnected(page, welcomes, WAIT.enterMs);
});

test('Refresh 503 khi nối lại: lớp phủ còn ≥ 6 s, vẫn ở màn Game, không CONNECT nào tới server, không đăng xuất', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(420_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcR' });
  const paths: string[] = [];
  page.on('request', (r) => paths.push(new URL(r.url()).pathname));
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } }),
    }),
  );
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const states = await watchAttribute(page, TID.reconnectOverlay, 'data-state');
  ws.rejectNextConnect('AUTH_EXPIRED');
  const cut = await ws.cut();
  await expect(overlay(page)).toHaveAttribute('data-state', 'reconnecting', { timeout: WAIT.stateMs });
  // Cửa sổ 6 s theo đồng hồ trang, tính từ lúc lớp phủ chuyển sang `reconnecting` (bộ ghi trong trang).
  const shown = (await states.read()).find((c) => c.value === 'reconnecting');
  if (shown === undefined) throw new Error('bộ ghi trong trang không thấy reconnecting');
  await page.waitForFunction((t) => performance.now() >= t, shown.t + OVERLAY_HOLD_MS, {
    timeout: OVERLAY_HOLD_MS + WAIT.travelMs,
  });
  const during = (await states.read()).filter((c) => c.t > shown.t && c.t <= shown.t + OVERLAY_HOLD_MS);
  await expect(page.getByTestId(TID.gameScreen)).toBeVisible();
  // CONNECT trang gửi sau lúc cắt (log trong trang) trừ CONNECT do route tự phục vụ = CONNECT tới được server.
  const connectsAfterCut = (await ws.pageFrames()).filter(
    (f) => f.dir === 'sent' && f.type === 'connect' && f.at > cut.pageAt,
  ).length;
  const mocked = ws.routed.filter((e) => e.via === 'mock' && e.dir === 'sent' && e.data.startsWith('40/game')).length;
  const forwardedConnects = connectsAfterCut - mocked;
  const refreshCalls = paths.filter((p) => p === '/api/auth/refresh').length;
  await page.unroute('**/api/auth/refresh');
  const welcomesNow = (await readDebug(page)).session.welcomes;
  await waitReconnected(page, welcomesNow, WAIT.enterMs);
  await attachJson(testInfo, 'refresh-503', {
    changesWithin6s: during,
    connectsAfterCut,
    mocked,
    forwardedConnects,
    refreshCalls,
    logoutCalls: paths.filter((p) => p === '/api/auth/logout').length,
  });
  expect(during, 'lớp phủ giữ reconnecting suốt 6 s').toEqual([]);
  expect(forwardedConnects).toBe(0);
  expect(refreshCalls, 'đã thử refresh').toBeGreaterThan(0);
  expect(paths).not.toContain('/api/auth/logout');
});

test('QA-P1-14: refresh khi nối lại trả lời sau 20 s → đúng 1 POST, không game-error, vào lại game; nối lại lần nữa vẫn được', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(420_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcQ' });
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const slow = await delayRefresh(page, SLOW_REFRESH_MS);
  const errors = await watchAttribute(page, TID.gameErrorMessage, '#text');
  ws.rejectNextConnect('AUTH_EXPIRED'); // lần nối lại bị từ chối → client ép refresh (PROTOCOL.md mục 2.3)
  const cut = await ws.cut();
  const first = await waitReconnected(page, (await readDebug(page)).session.welcomes, SLOW_REFRESH_MS + WAIT.enterMs);
  const callsUntilWelcome = slow.calls();
  const releasedT = slow.firstReleasedPageT();
  await slow.stop();
  // Nối lại lần nữa, refresh không bị giữ: cookie đã xoay ở lần chậm vẫn dùng được (chuỗi phiên không bị thu hồi).
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const welcomes = (await readDebug(page)).session.welcomes;
  ws.rejectNextConnect('AUTH_EXPIRED');
  await ws.cut();
  const second = await waitReconnected(page, welcomes, WAIT.enterMs);
  const errorTexts = (await errors.read()).filter((c) => c.value !== null);
  await attachJson(testInfo, 'refresh-slow', {
    cut,
    releasedT,
    callsUntilWelcome,
    calls: slow.calls(),
    failed: slow.failed(),
    releaseErrors: slow.releaseErrors(),
    errorTexts,
    busyRetries: [first.busyRetries, second.busyRetries],
  });
  expect(callsUntilWelcome, 'một POST refresh dùng chung tới lúc vào lại').toBe(1);
  expect(slow.failed(), 'trình duyệt không huỷ refresh').toEqual([]);
  expect(slow.releaseErrors()).toEqual([]);
  const pending = errorTexts.filter((c) => releasedT === null || c.t < releasedT);
  expect(pending, 'không có game-error trong lúc chờ refresh').toEqual([]);
  expect(slow.calls(), 'lần nối lại sau: thêm đúng một refresh').toBe(2);
  expect(slow.paths()).not.toContain('/api/auth/logout');
});

test('QA-P1-14: phản hồi refresh mất sau khi server đã xoay → lần sau là dùng lại (D-43) → về Đăng nhập "phiên đã kết thúc"', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(420_000);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcL' });
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const lost = await loseFirstRefreshResponse(page, request, SLOW_REFRESH_MS);
  const errors = await watchAttribute(page, TID.gameErrorMessage, '#text');
  ws.rejectNextConnect('AUTH_EXPIRED');
  const cut = await ws.cut();
  const notice = page.getByTestId(TID.loginNotice);
  await expect(notice).toBeVisible({ timeout: SLOW_REFRESH_MS + WAIT.travelMs });
  const errorTexts = (await errors.read()).filter((c) => c.value !== null);
  await attachJson(testInfo, 'refresh-lost', {
    cut,
    rotatedStatus: lost.rotatedStatus(),
    calls: lost.calls(),
    failed: lost.failed(),
    errorTexts,
    notice: await notice.innerText(),
  });
  await lost.stop();
  expect(lost.rotatedStatus(), 'server đã xoay token ở lần đầu').toBe(200);
  expect(lost.failed(), 'lần đầu: lỗi mạng thật ở trình duyệt').toHaveLength(1);
  expect(lost.calls(), 'lần sau gửi lại cookie cũ đúng một lần').toBe(2);
  await expect(notice).toHaveText(vi.notice.SESSION_EXPIRED);
  await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
  expect(errorTexts, `không bao giờ hiện game-error (${vi.errors.INTERNAL})`).toEqual([]);
  expect(lost.paths()).not.toContain('/api/auth/logout');
});

for (const suffix of repeatSuffixes()) {
  test(
    `NT1-51 (b): đóng tab → 41/game, B thấy biến mất (≤ 1 s ở perf); mở lại → lệch ≤ 32 px${suffix}`,
    { tag: SLA_TAG },
    async ({ page, context, browser, request, baseURL, browserName }, testInfo) => {
      test.setTimeout(420_000);
      const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
      await installDisconnectMark(page);
      await installPageSocketOrder(pageB);
      const framesB = recordSocketFrames(pageB);
      const a = await enterWorld(page, request, { place: PLACE_A, namePrefix: 'RcT' });
      await enterWorld(pageB, request, { place: PLACE_B, namePrefix: 'RcO' });
      const { eid } = await waitSpawnOf(framesB, labelOf(a));
      const pre = (await waitStanding(page)).server;
      const fromB = framesB.frames.length;
      const linkdead = await watchCloseTab(page, pageB, labelOf(a));
      const probe = startLoadProbe();
      await closeTab(page, browserName);
      await waitDespawnOf(framesB, eid, { fromIndex: fromB, timeoutMs: CLOSE_DESPAWN_MS });
      const load = probe.stop();

      const again = await context.newPage();
      await openApp(again);
      const seen = await readCloseTab(again, pageB, eid, linkdead);
      const despawnMs = await expectCloseTabDespawn(
        testInfo,
        'NT1-51 (b) đóng tab → người khác thấy biến mất',
        seen,
        load,
        browserName,
      );
      await playFromCharacterSelect(again);
      const d = await waitForDebug(again, (x) => x.session.enter !== null, 'session.enter');
      const offPx = spawnOffset(d, pre);
      await attachJson(testInfo, 'close-tab', { despawnMs, seen, pre, session: d.session, offPx, load });
      expect(d.session.resumed).toBe(false);
      expect(d.session.enter?.mapId).toBe(MAP);
      expect(offPx).toBeLessThanOrEqual(RELOAD_MAX_PX);
    },
  );
}
