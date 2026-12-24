// Đo "mượt" D-01 (NT1-23; QA MP-03): A (`localhost`) đi ngẫu nhiên 120 s trong `dawn_village` x ∈ [180, 780], B
// (`127.0.0.1`, D-06) quan sát; chấm bằng `__DW_DEBUG__.smoothness` của cả hai trang theo cổng nghiêm ngặt của A-303, A-304
// (support/smoothness.ts: mọi `over` = 0, `self.snaps` = 0; (a) đo lúc áp dụng snapshot, A-303; (b) (c) (d) theo A-304).
// Chỉ chạy ở `pnpm test:perf` (tag `@perf`, Chromium, 1 worker, máy rảnh; QA-P1-12): FPS ≥ 55 và các số đo khác phụ
// thuộc tốc độ dựng hình của máy, nên không thuộc gate hành vi. Mỗi cổng và phân phối được in trong bảng số đo; trình
// dựng hình WebGL của hai trang được ghi cạnh bảng (project perf dựng bằng GPU, A-353).
// Cổng dùng số cộng dồn lúc đọc `after` (từ 2 s sau welcome của mỗi trang, A-304, A-328); `before` chỉ để chẩn đoán.
// Chỉ việc tốn kém của bộ kiểm nằm ngoài cửa sổ đo, sau khi đọc `after`: kéo bản ghi của bộ lấy mẫu về (trang tuần tự
// hoá vài nghìn bản ghi, chặn luồng chính vài trăm ms) và dừng đo tải. Các lần đọc debug rẻ vẫn nằm trong cửa sổ theo
// thiết kế (chờ bắt đầu đo, lần đọc mỗi rAF của bộ lấy mẫu, lần đọc nhẹ trước mỗi thao tác và sau thao tác cuối của
// randomWalk, các lần chờ đứng yên; mỗi lần khứ hồi vài ms). Mọi thao tác bàn phím của bước đi, kể cả phím đầu tiên,
// nằm trong cửa sổ.
// B vẽ A trễ ~100 ms (nội suy), nên trước khi dừng ghi mẫu và đọc `after`, chờ A đứng yên rồi chờ B vẽ A đứng yên
// (support/smooth-settle.ts): mọi frame B vẽ cú dừng cuối của A đều được tính.
// Số đo bổ sung chỉ để báo cáo (`smoothness.extras`, TEST_PLAN mục 5.6.1: frame cạn dữ liệu, lệch lúc nhảy/rơi, mẫu độ
// trễ âm, frame bị loại so với sự kiện gián đoạn thật đếm trong log frame của Playwright) được ghi vào bảng số đo và
// perf-summary.json (support/smooth-extras.ts), không phải cổng. Cũng chỉ để báo cáo (QA-P1-18): giá trị và mốc giờ của
// từng vi phạm (`smoothness.violationLog`), tác vụ dài / LoAF / nhịp rAF / trễ hẹn giờ / message mỗi giây của hai trang
// (support/long-tasks.ts, cài trước khi trang tải), heap và mức bận luồng chính qua CDP (Chromium), trễ của tiến trình
// test (support/stall-samplers.ts), gộp quanh mỗi cụm vi phạm (support/stall-report.ts, stall-lines.ts).
// Lượt chỉ hợp lệ khi (support/smooth-validity.ts): A và B ở nguyên khu, không nối lại, bộ đo của cả hai không khởi
// động lại, B không di chuyển, A đi theo phím ở mọi thao tác có hướng mà trang A vẫn vẽ frame và không mở ô chat hay
// cửa sổ (support/walk-progress.ts), B thấy A suốt lượt đi. Không hợp lệ thì test đỏ trước các cổng mượt, với thông báo
// theo nguyên nhân: chỉ thao tác ngoài (chạy có đầu: không chạm bàn phím, chuột vào cửa sổ trình duyệt trong lúc đo)
// thì bảo chạy lại; có vấn đề có thể do game (nối lại, B mất A, A không đi mà không thấy thao tác ngoài) thì cần điều
// tra trước khi chạy lại.
import { expect, test } from './support/fixtures';
import { labelOf, recordSocketFrames, waitForDebug } from './support/game';
import { attachJson, recordWebglRenderer, startLoadProbe } from './support/machine-load';
import { randomWalk, readPageProbe } from './support/random-walk';
import { PERF_TAG, recordPerf } from './support/sla';
import { freezeSampler, samplerSteps, startSampler, stopSampler } from './support/smooth-sampler';
import { realDiscontinuities, recordSmoothExtras } from './support/smooth-extras';
import { waitDrawnAtRest } from './support/smooth-settle';
import { checkRunValidity, invalidRunMessage } from './support/smooth-validity';
import { gatePasses, nt123Gates, overCounts, readSmooth, splitViolations, windowDelta } from './support/smoothness';
import { enterPair, openSecondOrigin, waitForPartner } from './support/two-players';
import { disconnectPlacementClient } from './support/db';
import { collectStallProbe, installStallProbe } from './support/long-tasks';
import { recordStallReport } from './support/stall-lines';
import { buildStallReport } from './support/stall-report';
import { startCdpMetrics, startProcessLag } from './support/stall-samplers';

const MAP_ID = 'dawn_village';

test.afterAll(disconnectPlacementClient);

test(
  'NT1-23 (D-01): 2 phút A đi ngẫu nhiên, B quan sát — trễ nội suy, bước ≤ 32 px, FPS ≥ 55, lệch ≤ 33 px',
  { tag: PERF_TAG },
  async ({ page, browser, request, baseURL }, testInfo) => {
    test.setTimeout(420_000);
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    await installStallProbe(page);
    await installStallProbe(pageB);
    // Đọc trước khi vào game: tạo context WebGL tạm trong lúc đo có thể làm rớt frame.
    const renderer = { a: await recordWebglRenderer(page, testInfo), b: await recordWebglRenderer(pageB, testInfo) };
    const framesA = recordSocketFrames(page);
    const framesB = recordSocketFrames(pageB);
    const pair = await enterPair(page, pageB, request, {
      a: { place: { mapId: MAP_ID, x: 480, y: 512 }, namePrefix: 'SmA' },
      b: { place: { mapId: MAP_ID, x: 640, y: 512 }, namePrefix: 'SmB' },
    });
    const cdp = { a: await startCdpMetrics(page), b: await startCdpMetrics(pageB) };
    const processLag = startProcessLag();
    await waitForDebug(pageB, (d) => d.smoothness.measuring, 'B bắt đầu đo (2 s sau welcome)');
    await waitForDebug(page, (d) => d.smoothness.measuring, 'A đang đo');
    const eidA = (await waitForPartner(pageB, labelOf(pair.a))).eid;
    await startSampler(page);
    await startSampler(pageB);
    const probe = startLoadProbe();
    const from = { a: framesA.frames.length, b: framesB.frames.length };
    const windowFrom = Date.now(); // cửa sổ đo của báo cáo trang khựng (giờ hệ thống)
    const before = { a: await readSmooth(page), b: await readSmooth(pageB) };
    const walk = await randomWalk(page, 120_000, { xMin: 180, xMax: 780 });
    const settle = await waitDrawnAtRest(page, pageB, eidA);
    await freezeSampler(page);
    await freezeSampler(pageB);
    const after = { a: await readSmooth(page), b: await readSmooth(pageB) };
    const stallWindow = { fromEpochMs: windowFrom, toEpochMs: Date.now() };
    const to = { a: framesA.frames.length, b: framesB.frames.length };
    const probeB = await readPageProbe(pageB);
    const load = probe.stop();
    const recordsB = await stopSampler(pageB);
    const recordsA = await stopSampler(page);
    const cdpSamples = { a: (await cdp.a?.stop()) ?? null, b: (await cdp.b?.stop()) ?? null };
    const lagSeconds = processLag.stop();
    const probes = { a: await collectStallProbe(page), b: await collectStallProbe(pageB) };
    const steps = { a: samplerSteps(recordsA), b: samplerSteps(recordsB) };
    const validity = checkRunValidity({ mapId: MAP_ID, eidA, before, after, recordsA, recordsB, walk, probeB });
    const gates = nt123Gates(after.a, after.b);
    await attachJson(testInfo, 'nt1-23', {
      renderer,
      walk,
      load,
      settle,
      validity,
      gates: gates.map((g) => ({ ...g, pass: gatePasses(g) })),
      smoothness: { a: after.a.smoothness, b: after.b.smoothness, snapsA: after.a.snaps },
      windowDelta: { a: windowDelta(before.a, after.a), b: windowDelta(before.b, after.b) },
      violationsVsWindow: { a: splitViolations(after.a, before.a.now), b: splitViolations(after.b, before.b.now) },
      sampler: steps,
    });
    await recordPerf(testInfo, {
      name: 'NT1-23 chờ B vẽ A đứng yên trước khi đóng cửa sổ',
      value: settle.bWaitMs,
      unit: 'ms',
      load,
      note: `A đứng yên sau ${settle.aWaitMs} ms; B: ${settle.bPolls} lần đọc; ${settle.drawnAtRest ? 'đã' : 'CHƯA'} vẽ`,
    });
    const real = {
      a: realDiscontinuities(framesA.frames, from.a, to.a),
      b: realDiscontinuities(framesB.frames, from.b, to.b),
    };
    await recordSmoothExtras(
      testInfo,
      [
        { label: 'A', before: before.a, after: after.a, real: real.a },
        { label: 'B', before: before.b, after: after.b, real: real.b },
      ],
      load,
    );
    const stallPages = [
      { label: 'A', reading: after.a, probe: probes.a, cdp: cdpSamples.a, records: recordsA },
      { label: 'B', reading: after.b, probe: probes.b, cdp: cdpSamples.b, records: recordsB },
    ] as const;
    await recordStallReport(testInfo, () =>
      buildStallReport(
        stallPages.map(({ reading, ...p }) => ({
          ...p,
          log: reading.smoothness.violationLog,
          over: overCounts(reading),
        })),
        lagSeconds,
        stallWindow,
      ),
    );
    if (!validity.valid) throw new Error(invalidRunMessage(validity));
    expect
      .soft(settle.drawnAtRest, `B chưa vẽ A đứng yên sau ${settle.bWaitMs} ms: cửa sổ đo có thể thiếu frame cuối`)
      .toBe(true);
    for (const g of gates) {
      await recordPerf(testInfo, {
        name: `NT1-23 ${g.name}`,
        value: g.value,
        unit: g.kind === 'eq' ? 'lần' : 'mẫu',
        limit: g.limit,
        op: g.kind === 'eq' ? '==' : '>=',
        load,
      });
      if (g.kind === 'eq') expect.soft(g.value, `${g.name} (${load.note})`).toBe(g.limit);
      else expect.soft(g.value, g.name).toBeGreaterThanOrEqual(g.limit);
    }
    const sa = after.a.smoothness;
    const sb = after.b.smoothness;
    const distributions = [
      ['NT1-23 (a) B trễ nội suy p05', sb.interpDelayMs.p05, 'ms'],
      ['NT1-23 (a) B trễ nội suy p50', sb.interpDelayMs.p50, 'ms'],
      ['NT1-23 (a) B trễ nội suy p95', sb.interpDelayMs.p95, 'ms'],
      ['NT1-23 (b) A bước của mình lớn nhất', sa.stepPx.self.max, 'px'],
      ['NT1-23 (b) B bước người khác lớn nhất', sb.stepPx.others.max, 'px'],
      ['NT1-23 (c) A FPS thấp nhất (cửa sổ 1 s)', sa.fps.min, 'fps'],
      ['NT1-23 (c) B FPS thấp nhất (cửa sổ 1 s)', sb.fps.min, 'fps'],
      ['NT1-23 (d) A lệch của mình lớn nhất', sa.driftPx.self.max, 'px'],
      ['NT1-23 (d) B lệch người khác lớn nhất', sb.driftPx.others.max, 'px'],
      ['NT1-23 (d) B lệch người khác p95', sb.driftPx.others.p95, 'px'],
    ] as const;
    for (const [name, value, unit] of distributions) {
      await recordPerf(testInfo, { name, value, unit, load, note: 'phân phối, chẩn đoán (cổng là số `over`)' });
    }
    // Đối chiếu bộ lấy mẫu với bộ đo trong client: cửa sổ mẫu nằm trong cửa sổ đo nên max mẫu ≤ max đo + 0,5 px.
    const selfMax = sa.stepPx.self.max;
    const othersMax = sb.stepPx.others.max;
    if (steps.a.selfMax !== null && selfMax !== null) expect.soft(steps.a.selfMax).toBeLessThanOrEqual(selfMax + 0.5);
    if (steps.b.othersMax !== null && othersMax !== null) {
      expect.soft(steps.b.othersMax).toBeLessThanOrEqual(othersMax + 0.5);
    }
  },
);
