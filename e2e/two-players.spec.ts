// E2E hai người chơi (M4; ROADMAP 5.4; D-01, D-06, D-27): A ở `localhost`, B ở `127.0.0.1` (hai origin = "2 trình
// duyệt", D-06), cùng khu. Chạy trên cả ba trình duyệt. NT1-23 (D-01, 2 phút) ở e2e/smoothness.spec.ts (`@perf`).
// - NT1-22: mỗi bên thấy bên kia, đo từ ack `map:ready` `{ ok: true }` của người vào sau tới frame `entity:spawn` của
//   người kia ở mỗi trang, bằng mốc Date.now() mà mỗi trang tự ghi (support/page-socket-log.ts; ≤ 1 s chỉ kiểm ở perf,
//   tag `@sla`, QA-P1-12); nameplate "tên · Cấp n" (`vi.game.nameplate`), đang hiện; đúng một điểm mini-map.
// - NT1-24: A đứng, chạy, đi bộ, quay đầu, đứng, nhảy; mỗi pha giữ phím tới khi B (bộ lấy mẫu trong trang B, mỗi frame)
//   thấy đúng anim IDLE/RUN/WALK/RUN/IDLE/JUMP|FALL và cờ FACING_LEFT, theo đúng thứ tự; không dựa vào đồng hồ.
// - NT1-25: A qua cổng `windy_meadow` → `dawn_village`; B nhận `entity:despawn` của A (≤ 1 s sau `map:enter` của A ở
//   perf, đo bằng mốc của hai trang).
// - NT1-48 (D-27, A-314): một context, tab 1 = A trong game (ws-control), tab 2 đăng nhập B (cookie `dw_rt` bị ghi đè);
//   tab 1 bị cắt transport, lần nối lại nhận `AUTH_EXPIRED` giả → refresh trả tài khoản B → về Đăng nhập với
//   `vi.notice.ACCOUNT_CHANGED`; tab 1 không gọi `/api/auth/logout`, không gửi CONNECT nào sau phản hồi refresh, không
//   gửi `move:input` nào sau khi cắt.
// Vùng đặt (A-347): NT1-22/24 `dawn_village` x 1200–1600 (không có platform), NT1-25 `windy_meadow` x 150/450 (cạnh cổng
// trái), NT1-48 `windy_meadow` x 2500.
import type { Page } from '@playwright/test';
import { format } from '../apps/client/src/i18n/format';
import { vi } from '../apps/client/src/i18n/vi';
import { registerViaApi } from './support/api';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  despawnEids,
  enterWorld,
  entityByName,
  installPageSocketOrder,
  labelOf,
  payloadOf,
  readDebug,
  readPageLogEntries,
  readPageSocketOrder,
  recordSocketFrames,
  spawnedEntities,
  type SocketFrame,
} from './support/game';
import { BUSY_RETRIES, noteBusyRetry } from './support/busy';
import { attachJson, startLoadProbe } from './support/machine-load';
import { pageWindow } from './support/page-watch';
import { sharedGame } from './support/shared';
import { expectTiming, LIMITS, SLA_TAG, WAIT } from './support/sla';
import { entityTimeline, startSampler, stopSampler, waitSampled } from './support/smooth-sampler';
import { TID } from './support/test-ids';
import {
  enterPair,
  lastReadyAckOf,
  openSameOrigin,
  openSecondOrigin,
  waitDespawnOf,
  waitForPartner,
  waitSpawnOf,
} from './support/two-players';
import { gotoLogin, loginViaUi } from './support/ui';
import { newAccount } from './support/unique';
import { installWsControl } from './support/ws-control';

const { AnimId } = sharedGame;
const DOT_MATCH_PX = 2;

test.afterAll(disconnectPlacementClient);

async function dotsNear(page: Page, x: number): Promise<number> {
  const xs = await page
    .getByTestId(TID.hudMinimapPlayer)
    .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-world-x'))));
  return xs.filter((v) => Math.abs(v - x) <= DOT_MATCH_PX).length;
}

/** Frame `entity:spawn` đầu tiên trong log của trang có người mang nhãn `label`. */
function spawnOfIn(frames: readonly SocketFrame[], label: string): { frame: SocketFrame; eid: number } {
  for (const f of frames) {
    if (f.dir !== 'received' || f.event !== 'entity:spawn') continue;
    const found = spawnedEntities(f).find((e) => e.label === label);
    if (found !== undefined) return { frame: f, eid: found.eid };
  }
  throw new Error(`log trong trang không có entity:spawn của ${label}`);
}

test(
  'NT1-22, NT1-24: thấy nhau (≤ 1 s ở perf) kèm tên + cấp; anim và hướng mặt của A đúng ở B',
  { tag: SLA_TAG },
  async ({ page, browser, request, baseURL }, testInfo) => {
    test.setTimeout(300_000);
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    await installPageSocketOrder(page);
    await installPageSocketOrder(pageB);
    const probe = startLoadProbe();
    const { a, b } = await enterPair(page, pageB, request, {
      a: { place: { mapId: 'dawn_village', x: 1200, y: 512, facing: 'RIGHT' }, namePrefix: 'TpA' },
      b: { place: { mapId: 'dawn_village', x: 1500, y: 512, facing: 'LEFT' }, namePrefix: 'TpB' },
    });
    const labelA = labelOf(a);
    const labelB = labelOf(b);
    expect(new URL(page.url()).hostname).toBe('localhost');
    expect(new URL(pageB.url()).hostname).toBe('127.0.0.1');
    const [dA, dB] = [await readDebug(page), await readDebug(pageB)];
    expect(dB.map?.instanceId, 'cùng khu').toBe(dA.map?.instanceId);

    // enterPair đã chờ mỗi trang thấy người kia, nên frame spawn đã nằm trong log của trang.
    const [logA, logB] = [await readPageSocketOrder(page, 'wall'), await readPageSocketOrder(pageB, 'wall')];
    const ackA = lastReadyAckOf(logA);
    const ackB = lastReadyAckOf(logB);
    if (ackA === undefined || ackB === undefined) throw new Error('thiếu ack map:ready trong log của trang');
    const bothIn = Math.max(ackA.at, ackB.at);
    const aSeesB = spawnOfIn(logA, labelB);
    const bSeesA = spawnOfIn(logB, labelA);
    const load = probe.stop();
    const seeMs = { aSeesB: aSeesB.frame.at - bothIn, bSeesA: bSeesA.frame.at - bothIn };
    await attachJson(testInfo, 'see-each-other', { ...seeMs, ackA: ackA.at, ackB: ackB.at, load });
    await expectTiming(testInfo, 'NT1-22 A thấy B (từ ack map:ready)', LIMITS.see, seeMs.aSeesB, { load });
    await expectTiming(testInfo, 'NT1-22 B thấy A (từ ack map:ready)', LIMITS.see, seeMs.bSeesA, { load });

    for (const [viewer, label] of [
      [page, labelB],
      [pageB, labelA],
    ] as const) {
      const partner = await waitForPartner(viewer, label);
      expect(partner.nameplate).toBe(format(vi.game.nameplate, { player: label, level: partner.level }));
      expect(partner.nameplateVisible).toBe(true);
      await expect.poll(() => dotsNear(viewer, partner.x), { timeout: WAIT.stateMs }).toBe(1);
    }

    // NT1-24: mỗi pha giữ phím của A tới khi bộ lấy mẫu trong trang B thấy đúng anim + hướng, theo đúng thứ tự.
    const eidA = bSeesA.eid;
    const phases = [
      { label: 'idle-right', keys: [], anims: [AnimId.IDLE], facingLeft: false },
      { label: 'run-right', keys: ['KeyD'], anims: [AnimId.RUN], facingLeft: false },
      { label: 'walk-right', keys: ['ShiftLeft', 'KeyD'], anims: [AnimId.WALK], facingLeft: false },
      { label: 'run-left', keys: ['KeyA'], anims: [AnimId.RUN], facingLeft: true },
      { label: 'idle-left', keys: [], anims: [AnimId.IDLE], facingLeft: true },
      { label: 'jump', keys: ['Space'], anims: [AnimId.JUMP, AnimId.FALL], facingLeft: true },
      { label: 'landed-left', keys: [], anims: [AnimId.IDLE], facingLeft: true },
    ] as const;
    await startSampler(pageB);
    const reached: { label: string; record: number }[] = [];
    let from = 0;
    for (const phase of phases) {
      for (const key of phase.keys) await page.keyboard.down(key);
      try {
        from = await waitSampled(pageB, eidA, phase, from, WAIT.stateMs);
      } finally {
        for (const key of [...phase.keys].reverse()) await page.keyboard.up(key);
      }
      reached.push({ label: phase.label, record: from });
    }
    const timeline = entityTimeline(await stopSampler(pageB), eidA);
    const seen = new Set(timeline.map((s) => s.anim));
    await attachJson(testInfo, 'anim-phases', { reached, seenAnims: [...seen], samples: timeline.length });
    for (const anim of [AnimId.IDLE, AnimId.WALK, AnimId.RUN, AnimId.JUMP, AnimId.FALL]) {
      if (anim === AnimId.JUMP || anim === AnimId.FALL) continue; // pha nhảy chấp nhận JUMP hoặc FALL
      expect(seen.has(anim), `B thấy anim ${anim}`).toBe(true);
    }
    expect(seen.has(AnimId.JUMP) || seen.has(AnimId.FALL), 'B thấy anim JUMP hoặc FALL').toBe(true);
  },
);

test(
  'NT1-25: A qua cổng → B nhận despawn của A (≤ 1 s sau map:enter của A ở perf)',
  { tag: SLA_TAG },
  async ({ page, browser, request, baseURL }, testInfo) => {
    test.setTimeout(300_000);
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    await installPageSocketOrder(page);
    await installPageSocketOrder(pageB);
    const framesA = recordSocketFrames(page);
    const framesB = recordSocketFrames(pageB);
    const { a } = await enterPair(page, pageB, request, {
      a: { place: { mapId: 'windy_meadow', x: 150, y: 640, facing: 'LEFT' }, namePrefix: 'PtA' },
      b: { place: { mapId: 'windy_meadow', x: 450, y: 640 }, namePrefix: 'PtB' },
    });
    const { eid } = await waitSpawnOf(framesB, labelOf(a));
    const fromA = framesA.frames.length;
    const fromB = framesB.frames.length;
    const probe = startLoadProbe();
    await page.keyboard.down('KeyA');
    const enter = await framesA
      .waitForReceived('map:enter', (f) => payloadOf(f).reason === 'portal', {
        fromIndex: fromA,
        timeoutMs: WAIT.travelMs,
      })
      .finally(() => page.keyboard.up('KeyA'));
    await waitDespawnOf(framesB, eid, { fromIndex: fromB, timeoutMs: WAIT.stateMs });
    const load = probe.stop();
    expect(payloadOf(enter)).toMatchObject({ mapId: 'dawn_village', reason: 'portal' });
    const enterInA = (await readPageSocketOrder(page, 'wall')).find(
      (f) => f.dir === 'received' && f.event === 'map:enter' && payloadOf(f).reason === 'portal',
    );
    const despawnInB = (await readPageSocketOrder(pageB, 'wall')).find(
      (f) => f.dir === 'received' && f.event === 'entity:despawn' && despawnEids(f).includes(eid),
    );
    expect(enterInA, 'trang A ghi được map:enter').toBeDefined();
    expect(despawnInB, 'trang B ghi được despawn của A').toBeDefined();
    const despawnMs = (despawnInB?.at ?? Number.NaN) - (enterInA?.at ?? Number.NaN);
    await attachJson(testInfo, 'portal-despawn', { despawnMs, enter: payloadOf(enter), load });
    await expectTiming(testInfo, 'NT1-25 qua cổng → người ở map cũ thấy biến mất', LIMITS.despawn, despawnMs, {
      load,
    });
    await expect
      .poll(async () => entityByName(await readDebug(pageB), labelOf(a)), { timeout: WAIT.stateMs })
      .toBeUndefined();
  },
);

test('NT1-48: tab 2 đăng nhập B → tab 1 nối lại, refresh ra tài khoản khác → về Đăng nhập, không gọi logout', async ({
  page,
  context,
  browser,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(480_000);
  // Lượt mà server bị bỏ đói CPU trả refresh chậm hơn hạn 15 s của client (client gọi refresh lại, D-43 coi là dùng lại
  // token và thu hồi phiên) chưa đủ điều kiện kết luận: làm lại với context mới (support/busy.ts, A-349).
  for (let attempt = 1; ; attempt += 1) {
    const ctx = attempt === 1 ? context : await openSameOrigin(browser, baseURL);
    const tab1 = attempt === 1 ? page : await ctx.newPage();
    const ws = await installWsControl(tab1);
    const tab2 = await ctx.newPage();
    await gotoLogin(tab2); // mở trước khi A đăng nhập: chưa có cookie nên hiện form đăng nhập
    const accountB = newAccount();
    await registerViaApi(request, accountB);
    await enterWorld(tab1, request, { place: { mapId: 'windy_meadow', x: 2500, y: 640 }, namePrefix: 'AcA' });
    const tab1Paths: string[] = [];
    tab1.on('request', (r) => tab1Paths.push(new URL(r.url()).pathname));

    await loginViaUi(tab2, accountB); // Set-Cookie dw_rt của B ghi đè cookie của A trong cùng context
    await expect(tab2.getByTestId(TID.charCreateName)).toBeVisible();
    ws.rejectNextConnect('AUTH_EXPIRED');
    const cut = await ws.cut();
    const notice = tab1.getByTestId(TID.loginNotice);
    await expect(notice).toBeVisible({ timeout: WAIT.travelMs });
    const refreshCalls = tab1Paths.filter((p) => p === '/api/auth/refresh').length;
    if ((await notice.innerText()).trim() !== vi.notice.ACCOUNT_CHANGED && refreshCalls > 1 && attempt < BUSY_RETRIES) {
      noteBusyRetry(
        `NT1-48 lượt ${attempt}: ${refreshCalls} lần gọi refresh (refresh chậm hơn hạn của client), làm lại`,
      );
      continue;
    }
    await expect(notice).toHaveText(vi.notice.ACCOUNT_CHANGED);
    await expect(tab1.getByTestId(TID.loginUsername)).toBeVisible();
    await pageWindow(tab1, 2_000, 20); // cửa sổ quan sát trong trang: không còn CONNECT hay input nào

    // Mọi mốc là performance.now() của trang: lúc cắt, lúc phản hồi refresh về (Resource Timing), frame trong trang.
    const refreshEnd = await tab1.evaluate(
      (after) =>
        performance
          .getEntriesByType('resource')
          .filter((e) => e.name.includes('/api/auth/refresh') && e.startTime > after)
          .map((e) => (e as PerformanceResourceTiming).responseEnd)[0] ?? null,
      cut.pageAt,
    );
    const sentAfter = (frames: SocketFrame[], t: number) => frames.filter((f) => f.dir === 'sent' && f.at > t);
    const pageFrames = await ws.pageFrames();
    const report = {
      attempt,
      cut,
      refreshEnd,
      refreshCalls,
      connectsAfterCut: sentAfter(pageFrames, cut.pageAt).filter((f) => f.type === 'connect').length,
      connectsAfterRefresh:
        refreshEnd === null ? null : sentAfter(pageFrames, refreshEnd).filter((f) => f.type === 'connect').length,
      // `move:input` giao cho một socket còn OPEN sau lúc cắt (lần gọi send trên socket đang đóng không tới đâu cả).
      inputsAfterCut: (await readPageLogEntries(tab1)).filter(
        (e) => e.dir === 'sent' && e.t > cut.pageAt && e.rs === 1 && e.data.includes('"move:input"'),
      ).length,
      forwardedInputsViaRoute: ws.routed.filter(
        (e) => e.via === 'forwarded' && e.dir === 'sent' && e.data.includes('"move:input"'),
      ).length,
      logoutCalls: tab1Paths.filter((p) => p === '/api/auth/logout').length,
      polling: ws.polling,
    };
    await attachJson(testInfo, 'account-changed', report);
    expect(refreshEnd, 'tab 1 đã refresh sau AUTH_EXPIRED').not.toBeNull();
    expect(report.connectsAfterRefresh).toBe(0);
    expect(report.inputsAfterCut).toBe(0);
    expect(report.forwardedInputsViaRoute).toBe(0);
    expect(report.logoutCalls).toBe(0);
    return;
  }
});
