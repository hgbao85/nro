// E2E NT1-30 cắt mạng thật (QA-P1-16; D-26, D-55; PROTOCOL.md mục 1.4), cả ba trình duyệt. Như proxy cắt mạng của QA
// (qa/tools/cut-proxy.mjs): lúc cắt trang đóng socket /game (server thấy `transport close` ngay), rồi trong D ms theo
// đồng hồ trang MỌI kết nối mới bị từ chối ngay (ws-control `refuse()`, support/ws-refuse.ts: WebSocket bị đóng trước
// khi tới server, long-polling bị huỷ), nên mỗi lần thử của client hỏng nhanh rồi chờ lần kế theo lịch D-55. Không giữ
// lần thử nào (khác NT1-30 "mạng treo" ở reconnect.spec.ts). Lớp phủ ghi trong trang từ trước lúc cắt.
// - Mặc định (`DW_REPEAT`): cắt 5 s → ≥ 2 lần thử bị từ chối; lần thử bị từ chối đi đường hỏng nhanh (WebSocket chưa
//   từng mở và đã đóng; mỗi cái đóng trước lúc hết cắt kéo theo một XHR long-polling bị từ chối, tức engine.io nhận
//   `error`, không chờ hạn mở 3 s); welcome đầu tiên sau lúc cắt `resumed: true` và tới trước grace 10 s tính từ lúc
//   cắt; `map:enter` 'resume'; spawn lệch ≤ 1 px so với vị trí server trước lúc cắt; lớp phủ ẩn → reconnecting →
//   reconnected → ẩn. Ở gate (playwright.gate.config.ts, A-387) các test NT1-30 chạy riêng 1 worker, sau pha song
//   song.
// - Ma trận tuỳ chọn `DW_CUT_MATRIX` (ví dụ '3000,5000,7000,9000'; không thuộc gate mặc định, chọn riêng bằng
//   `--grep "ma trận"`): một test mỗi độ dài cắt (nhân `DW_REPEAT`), kết quả mong đợi theo support/cut-outcome.ts.
// Mốc bắt đầu từng lần thử (so với lúc cắt, đồng hồ trang) và cửa sổ mong đợi theo lịch chỉ ghi vào JSON `network-cut-*`
// và chú thích `network-cut`, không kiểm trong gate (giới hạn thời gian của gate chỉ chống treo, A-349); grace 10 s là
// điều kiện của tiêu chí. Quy tắc làm lại lượt: support/reconnect-round.ts (QA-P1-16).
// Vùng đặt: `windy_meadow` x 2400, nền phẳng (như NT1-30 ở reconnect.spec.ts).
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import type { DwDebugSnapshot } from '../apps/client/src/game/debug/debug-types';
import { noteBusyRetry, waitReconnected, waitServerResponsive } from './support/busy';
import {
  cutExpectation,
  cutMatrix,
  expectedSuccessWindow,
  guaranteedRefusals,
  type CutExpectation,
} from './support/cut-outcome';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import { enterWorld, readDebug, waitStanding } from './support/game';
import { attachJson, startLoadProbe, type LoadProbe, type MachineLoad } from './support/machine-load';
import { watchAttribute, type AttributeChange } from './support/page-watch';
import { redoReason, redropRedoReason, roundFacts, type RoundFacts } from './support/reconnect-round';
import {
  expectOverlayHidden,
  sequenceOf,
  spawnOffset,
  untilPageTime,
  waitConnectionSettled,
} from './support/reconnect-support';
import { repeatSuffixes } from './support/repeat';
import { sharedNet } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { installWsControl, type CutResult, type WsControl } from './support/ws-control';
import type { RefusalReport } from './support/ws-refuse';

const { RECONNECT_GRACE_MS } = sharedNet;
const MAP = 'windy_meadow';
const PLACE = { mapId: MAP, x: 2400, y: 640 } as const;
const DEFAULT_CUT_MS = 5_000; // NT1-30: cắt mạng 5 s (độ dài kịch bản, không phải ngưỡng đo)
// Số lần thử bị từ chối tối thiểu (đường hỏng nhanh): 2 khi cắt ≥ 4 s (lần 1 và 2 của D-55 bắt đầu muộn nhất 1,5 s và
// 3,5 s sau lúc client phát hiện, cộng lề 0,5 s cho độ trễ phát hiện và hẹn giờ trễ), ít hơn khi cắt ngắn hơn
// (support/cut-outcome.ts `guaranteedRefusals`).
const MIN_REFUSED = 2;
const ROUNDS = 5; // số lượt tối đa khi được làm lại (support/reconnect-round.ts)
const CALM_PING_MS = 500; // trước mỗi lượt chờ một lúc ping ≤ 500 ms (tối đa WAIT.travelMs)
const RESUME_EXACT_PX = 1;
const RELOAD_MAX_PX = 32; // nạp lại từ DB: ≤ 1 tile (NT1-51)

test.afterAll(disconnectPlacementClient);

interface CutRound {
  readonly pre: { readonly x: number; readonly y: number };
  readonly calmPingMs: number | null;
  readonly cut: CutResult;
  /** performance.now() của trang lúc `restore()` (sau mốc hết từ chối `cut.pageAt + cutMs`). */
  readonly restoredT: number | null;
  readonly d: DwDebugSnapshot;
  readonly facts: RoundFacts;
  readonly refusal: RefusalReport;
  readonly states: { read(): Promise<AttributeChange[]> };
  readonly probe: LoadProbe;
}

/** Một lượt: cắt, từ chối mọi kết nối mới `cutMs` theo đồng hồ trang, chờ client tự nối lại. */
async function cutRound(page: Page, ws: WsControl, cutMs: number): Promise<CutRound> {
  const pre = (await waitStanding(page)).server;
  const calmPingMs = await waitServerResponsive(page, CALM_PING_MS, WAIT.travelMs);
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const welcomes = (await readDebug(page)).session.welcomes;
  const states = await watchAttribute(page, TID.reconnectOverlay, 'data-state');
  const probe = startLoadProbe();
  await ws.refuse();
  const cut = await ws.cut();
  await ws.restoreAt(cut.pageAt + cutMs); // hết từ chối đúng mốc trang (trang tự quyết, không chờ Playwright)
  await untilPageTime(page, cut.pageAt + cutMs, cutMs + WAIT.travelMs);
  const restoredT = await ws.restore();
  const { frame: d, busyRetries } = await waitReconnected(page, welcomes, WAIT.enterMs);
  const facts = roundFacts(await ws.pageFrames(), cut.pageAt, busyRetries);
  const refusal = await ws.refusals(cut.pageAt);
  return { pre, calmPingMs, cut, restoredT, d, facts, refusal, states, probe };
}

const ms = (value: number): number => Math.round(value);

/** Dữ liệu báo cáo của lượt: mọi lần thử so với lúc cắt (đồng hồ trang), lần nối được, welcome, lịch mong đợi. */
function roundReport(r: CutRound, cutMs: number, expectation: CutExpectation, extra: Record<string, unknown>) {
  const sockets = r.refusal.entries.filter((e) => e.transport === 'websocket');
  const successIndex = sockets.findIndex((e) => !e.refused);
  const success = sockets[successIndex];
  return {
    cutMs,
    expectation,
    calmPingMs: r.calmPingMs,
    attempts: r.refusal.entries.map((e) => ({
      transport: e.transport,
      atMs: ms(e.t - r.cut.pageAt),
      refused: e.refused,
      opened: e.opened,
      closedAfterMs: e.closedT === null ? null : ms(e.closedT - e.t),
    })),
    refusedWebsocket: sockets.filter((e) => e.refused).length,
    refusedPolling: r.refusal.entries.filter((e) => e.transport === 'polling').length,
    successAttempt: success === undefined ? null : successIndex + 1,
    successAtMs: success === undefined ? null : ms(success.t - r.cut.pageAt),
    welcomeAfterMs: Number.isFinite(r.facts.welcomeAfterMs) ? ms(r.facts.welcomeAfterMs) : null,
    resumed: r.facts.resumed,
    resumedInTime: r.facts.resumedInTime,
    busy: r.facts.busy,
    expectedRefusedAtLeast: guaranteedRefusals(cutMs),
    expectedSuccess: expectedSuccessWindow(cutMs),
    restoreLateMs: r.restoredT === null ? null : ms(r.restoredT - (r.cut.pageAt + cutMs)),
    routeClosedAfterCutMs: r.refusal.routeClosedAt.filter((t) => t >= r.cut.at).map((t) => t - r.cut.at),
    pollingAbortedAfterCutMs: r.refusal.pollingAbortedAt.filter((t) => t >= r.cut.at).map((t) => t - r.cut.at),
    cut: r.cut,
    pre: r.pre,
    session: r.d.session,
    ...extra,
  };
}

/** Một dòng đọc nhanh trong báo cáo HTML: mốc từng lần thử WebSocket, welcome, resumed. */
function noteRound(report: ReturnType<typeof roundReport>): void {
  const tries = report.attempts
    .filter((a) => a.transport === 'websocket')
    .map((a) => `${a.atMs}${a.refused ? ' (từ chối)' : ''}`)
    .join(', ');
  test.info().annotations.push({
    type: 'network-cut',
    description:
      `cắt ${report.cutMs} ms (mong đợi ${report.expectation}): lần thử lúc ${tries} ms; welcome sau ` +
      `${report.welcomeAfterMs ?? '?'} ms, resumed ${String(report.resumed)}`,
  });
}

/**
 * Lần thử bị từ chối đi đúng đường hỏng nhanh (phép kiểm cấu trúc, không phải ngưỡng thời gian, A-349): mỗi WebSocket
 * bị từ chối chưa từng mở và đã đóng; mỗi cái đóng trước lúc hết cắt (đồng hồ trang) phát `error`, engine.io chuyển
 * sang long-polling ngay trong cùng tác vụ (`tryAllTransports`) và XHR đó cũng bị từ chối. Đường "treo" (WebSocket chỉ
 * `close`, Manager chờ hạn mở 3 s) không tạo XHR long-polling nào, nên số XHR bị từ chối < số WebSocket đó.
 */
function expectFastFail(r: CutRound, cutMs: number, refusedPolling: number): void {
  const restoreMark = r.cut.pageAt + cutMs;
  const refused = r.refusal.entries.filter((e) => e.transport === 'websocket' && e.refused);
  refused.forEach((e, i) => {
    expect({ opened: e.opened, closed: e.closedT !== null }, `WebSocket bị từ chối thứ ${i + 1}`).toEqual({
      opened: false,
      closed: true,
    });
  });
  const closedInCut = refused.filter((e) => e.closedT !== null && e.closedT < restoreMark).length;
  expect(
    refusedPolling,
    'mỗi WebSocket bị từ chối kéo theo một XHR long-polling bị từ chối (engine.io nhận error)',
  ).toBeGreaterThanOrEqual(closedInCut);
}

function expectRound(
  r: CutRound,
  report: ReturnType<typeof roundReport>,
  expectation: CutExpectation,
  sequence: readonly (string | null)[],
  offPx: number,
): void {
  const minRefused = Math.min(MIN_REFUSED, guaranteedRefusals(report.cutMs));
  expect(report.refusedWebsocket, 'số lần thử bị từ chối ngay trong lúc cắt (đường hỏng nhanh)').toBeGreaterThanOrEqual(
    minRefused,
  );
  expectFastFail(r, report.cutMs, report.refusedPolling);
  expect(r.facts.busy, 'server từ chối mọi lượt nối lại vì bận').toBe(0);
  if (expectation === 'resume') {
    expect(r.facts.resumed, `welcome đầu tiên sau lúc cắt resume (tới sau ${report.welcomeAfterMs} ms)`).toBe(true);
    expect(r.facts.welcomeAfterMs, 'welcome tới trước grace tính từ lúc cắt (đồng hồ trang)').toBeLessThan(
      RECONNECT_GRACE_MS,
    );
    expect(r.d.session.enter?.reason).toBe('resume');
    expect(offPx).toBeLessThanOrEqual(RESUME_EXACT_PX);
    // Chỉ xét chuỗi của lần mất mạng này; lần mất kết nối khác về sau (máy bận) không thuộc kịch bản.
    expect(sequence.slice(0, 4), 'lớp phủ: ẩn → reconnecting → reconnected → ẩn').toEqual([
      null,
      'reconnecting',
      'reconnected',
      null,
    ]);
  } else if (expectation === 'reload') {
    expect(r.facts.resumed, `cắt quá mọi lần theo mốc: nối lại sau grace (${report.welcomeAfterMs} ms)`).toBe(false);
    expect(r.d.session.enter?.mapId).toBe(MAP);
    expect(offPx).toBeLessThanOrEqual(RELOAD_MAX_PX);
  }
}

async function runCut(page: Page, request: APIRequestContext, testInfo: TestInfo, cutMs: number): Promise<void> {
  const expectation = cutExpectation(cutMs);
  const ws = await installWsControl(page);
  await enterWorld(page, request, { place: PLACE, namePrefix: 'NcA' });
  for (let round = 1; ; round += 1) {
    const r = await cutRound(page, ws, cutMs);
    const calm = { pingMs: r.calmPingMs, limitMs: CALM_PING_MS };
    const redo = redoReason(r.facts, calm, expectation === 'resume');
    if (redo !== null && round < ROUNDS) {
      noteBusyRetry(`NT1-30 cắt ${cutMs} ms, lượt ${round}: ${redo}, làm lại`);
      await attachJson(
        testInfo,
        `network-cut-${cutMs}-redo-${round}`,
        roundReport(r, cutMs, expectation, { round, redo }),
      );
      continue;
    }
    await expectOverlayHidden(page, TID.reconnectOverlay, r.states, WAIT.stateMs);
    const load: MachineLoad = r.probe.stop();
    const sequence = sequenceOf(await r.states.read());
    const offPx = spawnOffset(r.d, r.pre);
    // Mất kết nối thêm một lần trước khi lớp phủ ẩn: chỉ làm lại khi ping trước lượt chưa lần nào ổn
    // (support/reconnect-round.ts `redropRedoReason`); ping bình thường thì phép kiểm chuỗi lớp phủ quyết định.
    const redrop = expectation === 'resume' ? redropRedoReason(r.facts, calm, sequence) : null;
    if (redrop !== null && round < ROUNDS) {
      noteBusyRetry(`NT1-30 cắt ${cutMs} ms, lượt ${round}: ${redrop}, làm lại`);
      await attachJson(
        testInfo,
        `network-cut-${cutMs}-redo-${round}`,
        roundReport(r, cutMs, expectation, { round, redo: redrop, offPx, overlaySequence: sequence, load }),
      );
      continue;
    }
    const report = roundReport(r, cutMs, expectation, { round, offPx, overlaySequence: sequence, load });
    noteRound(report);
    await attachJson(testInfo, `network-cut-${cutMs}`, report);
    expectRound(r, report, expectation, sequence, offPx);
    return;
  }
}

for (const suffix of repeatSuffixes()) {
  test(`NT1-30 cắt mạng thật 5 s: mọi lần thử trong lúc cắt bị từ chối ngay → resumed, giữ đúng vị trí; lớp phủ${suffix}`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(900_000);
    await runCut(page, request, testInfo, DEFAULT_CUT_MS);
  });
}

for (const cutMs of cutMatrix()) {
  for (const suffix of repeatSuffixes()) {
    test(`NT1-30 ma trận cắt mạng ${cutMs} ms (mong đợi ${cutExpectation(cutMs)})${suffix}`, async ({
      page,
      request,
    }, testInfo) => {
      test.setTimeout(900_000);
      await runCut(page, request, testInfo, cutMs);
    });
  }
}
