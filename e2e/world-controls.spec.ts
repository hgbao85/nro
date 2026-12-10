// E2E điều khiển bàn phím (P1-47, NT1-35 phần di chuyển, NT1-17 phần trình duyệt; QA CTL-01..03, 05), chạy trên cả
// ba trình duyệt. Enter, O và đứng yên khi gõ chat kiểm ở chat.spec.ts và settings.spec.ts. Tốc độ đo từ snapshot của
// server theo từng tick (support/motion.ts: cặp snapshot cách 1 tick, Δx đúng bằng số bước nguyên; không phụ thuộc FPS,
// độ trễ hay input tới thành đợt khi máy quá tải); đỉnh nhảy đo trong trang từ `__DW_DEBUG__.self.recentStepY` (y dự
// đoán sau mỗi bước 50 ms, A-229) và đối chiếu snapshot của server sau khi server đã cho nhân vật tiếp đất. Hai phép đo
// này theo bước vật lý, không theo đồng hồ, nên kiểm ở cả gate lẫn perf (số đo in ở `pnpm test:perf`). "Dừng ≤ 200 ms
// sau khi mất focus" (NT1-35) đo trong trang; ngưỡng 200 ms chỉ kiểm ở perf, gate giữ giới hạn chống treo (QA-P1-12).
// Nhân vật đặt ở đầu trái `dawn_village` (vùng chung của các spec không đếm người chơi khác).
import type { Page } from '@playwright/test';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  holdKeys,
  readDebug,
  recordSocketFrames,
  selfOf,
  waitStanding,
  type DwDebugSnapshot,
  type SocketFrameLog,
} from './support/game';
import { BUSY_RETRIES, noteBusyRetry } from './support/busy';
import { attachJson, startLoadProbe } from './support/machine-load';
import {
  expectedJumpApex,
  MAX_STEP_DX_ERROR_PX,
  measureGroundSpeed,
  waitServerJump,
  waitServerStopped,
  type SelfSample,
} from './support/motion';
import { installKeyLog, observeSelfX, trackJump } from './support/page-watch';
import { sharedGame } from './support/shared';
import { expectTiming, LIMITS, recordPerf, SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';

const { RUN_SPEED, WALK_SPEED } = sharedGame;

const SPEED_TOLERANCE = 0.02;
const APEX_TOLERANCE_PX = 2;
/** Mỗi bước đếm được là một phép đo chính xác (Δx đúng n × 11 px hoặc n × 5,5 px), nên 20 bước (1 s) là đủ. */
const MIN_SERVER_STEPS = 20;

test.afterAll(disconnectPlacementClient);

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

interface BlurSample {
  t: number;
  x: number;
  serverX: number;
  corrections: number;
}

/** Mốc cuối (ms sau blur) mà x dự đoán đổi do bước cục bộ, mốc cuối do server sửa, mốc cuối x server đổi. */
function analyzeBlurTrace(trace: readonly BlurSample[]): {
  localStopMs: number;
  correctionMs: number[];
  serverStopMs: number;
} {
  let localStopMs = 0;
  let serverStopMs = 0;
  const correctionMs: number[] = [];
  for (let i = 1; i < trace.length; i += 1) {
    const cur = trace[i];
    const prev = trace[i - 1];
    if (cur === undefined || prev === undefined) continue;
    if (Math.abs(cur.serverX - prev.serverX) > 0.01) serverStopMs = cur.t;
    if (Math.abs(cur.x - prev.x) <= 0.01) continue;
    if (cur.corrections !== prev.corrections) correctionMs.push(cur.t);
    else localStopMs = cur.t;
  }
  return { localStopMs, correctionMs, serverStopMs };
}

/** Giữ các phím trong `ms` (thời lượng thao tác), rồi chờ server cho thấy đã dừng. */
async function moveAndMeasure(page: Page, frames: SocketFrameLog, keys: readonly string[], vx: number, ms: number) {
  const from = frames.frames.length;
  await holdKeys(page, keys, ms);
  return measureGroundSpeed(await waitServerStopped(frames, from, vx, WAIT.travelMs), vx);
}

test(
  'chạy 220 px/s, Shift đi bộ 110 px/s (theo từng tick server), đỉnh nhảy 106,75 px (CTL-01)',
  { tag: SLA_TAG },
  async ({ page, request }, testInfo) => {
    test.setTimeout(240_000);
    const frames = recordSocketFrames(page);
    await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 200, y: 512 }, namePrefix: 'Ctl' });

    const run = await moveAndMeasure(page, frames, ['KeyD'], RUN_SPEED, 3_200);
    const walk = await moveAndMeasure(page, frames, ['ShiftLeft', 'KeyA'], -WALK_SPEED, 3_200);
    await attachJson(testInfo, 'speeds', { run, walk });
    expect(run, 'không có đoạn chạy liên tục trong snapshot').not.toBeNull();
    expect(walk, 'không có đoạn đi bộ liên tục trong snapshot').not.toBeNull();
    if (run === null || walk === null) return;
    expect(run.steps).toBeGreaterThanOrEqual(MIN_SERVER_STEPS);
    expect(walk.steps).toBeGreaterThanOrEqual(MIN_SERVER_STEPS);
    expect(run.irregular).toBe(0);
    expect(walk.irregular).toBe(0);
    expect(run.maxStepError).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
    expect(walk.maxStepError).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
    expect(Math.abs(run.speed - RUN_SPEED)).toBeLessThanOrEqual(RUN_SPEED * SPEED_TOLERANCE);
    expect(Math.abs(Math.abs(walk.speed) - WALK_SPEED)).toBeLessThanOrEqual(WALK_SPEED * SPEED_TOLERANCE);
    await recordPerf(testInfo, { name: 'NT1-17 tốc độ chạy (theo tick server)', value: run.speed, unit: 'px/s' });
    await recordPerf(testInfo, { name: 'NT1-17 tốc độ đi bộ (theo tick server)', value: walk.speed, unit: 'px/s' });

    // Nhảy tại chỗ: đứng yên trên đất (dự đoán khớp server) rồi chạm Space (chốt "đã nhấn", A-230). Đỉnh dự đoán đo
    // trong trang; snapshot server chờ tới khi server nhảy xong. Lượt mà server bỏ input nhảy vì input tới thành đợt
    // (D-35, máy quá tải) chưa đủ điều kiện kết luận: nhảy lại, tối đa BUSY_RETRIES lượt (QA-P1-12).
    let y0 = 0;
    let apex = 0;
    let steps: readonly number[] = [];
    let server: { samples: SelfSample[]; jumped: boolean } = { samples: [], jumped: false };
    for (let attempt = 1; ; attempt += 1) {
      y0 = (await waitStanding(page)).predicted.y;
      const from = frames.frames.length;
      const jump = await trackJump(page);
      await page.keyboard.press('Space');
      await jump.landed(WAIT.stateMs);
      const self = selfOf(await readDebug(page));
      steps = self.recentStepY;
      apex = y0 - (await jump.stop());
      server = await waitServerJump(frames, from, self.ackSeq + self.pendingInputs, WAIT.stateMs);
      if (server.jumped || attempt >= BUSY_RETRIES) break;
      noteBusyRetry(`CTL-01 lượt nhảy ${attempt}: server không nhận input nhảy (input tới thành đợt, D-35), nhảy lại`);
    }
    expect(server.jumped, 'snapshot server: rời đất rồi tiếp đất').toBe(true);
    const snapshotYs = server.samples.map((s) => s.y);
    const snapshotApex = y0 - Math.min(...snapshotYs);
    const expected = expectedJumpApex();
    await attachJson(testInfo, 'jump', { y0, apex, snapshotApex, expected, recentStepY: steps });
    await recordPerf(testInfo, {
      name: 'NT1-17 đỉnh nhảy, lệch so với 106,75 px (dự đoán)',
      value: Math.round(Math.abs(apex - expected) * 100) / 100,
      unit: 'px',
      limit: APEX_TOLERANCE_PX,
      op: '<=',
      note: `đỉnh ${apex} px, theo snapshot server ${snapshotApex} px`,
    });
    expect(Math.abs(apex - expected)).toBeLessThanOrEqual(APEX_TOLERANCE_PX);
    // Snapshot là vị trí cuối tick; một tick xử lý ≤ MAX_INPUTS_PER_TICK bước nên mẫu gần đỉnh nhất lệch ≤ 1 bước.
    expect(snapshotApex).toBeGreaterThanOrEqual(expected - 3);
  },
);

test(
  'Space/mũi tên không cuộn trang; mất focus khi giữ D → dừng (≤ 200 ms ở perf); cửa sổ mở thì khoá phím (CTL-02, 03, 05)',
  { tag: SLA_TAG },
  async ({ page, request }, testInfo) => {
    test.setTimeout(240_000);
    await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 300, y: 512 }, namePrefix: 'Key' });
    const keys = await installKeyLog(page);

    // CTL-03: Space và 4 mũi tên bị preventDefault (listener của test chạy sau listener của client), trang không cuộn.
    const scroll = () =>
      page.evaluate(() => [window.scrollX, window.scrollY, document.scrollingElement?.scrollTop ?? 0]);
    const scrollBefore = await scroll();
    const codes = ['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
    for (const code of codes) await page.keyboard.press(code);
    await keys.waitFor('keyup', 'ArrowRight', 1);
    const downs = (await keys.read()).filter((e) => e.type === 'keydown');
    expect(downs.map((e) => ({ code: e.code, prevented: e.prevented }))).toEqual(
      codes.map((code) => ({ code, prevented: true })),
    );
    expect(await scroll()).toEqual(scrollBefore);

    // Trái + phải cùng lúc → đứng yên (MASTER_SPEC Phần 18): quan sát trong trang khi trang ĐÃ nhận cả hai phím.
    await waitStanding(page); // cú nhảy ở trên đã tiếp đất
    const nD = await keys.count('keydown', 'KeyD');
    await page.keyboard.down('KeyA');
    await page.keyboard.down('KeyD');
    try {
      await keys.waitFor('keydown', 'KeyD', nD + 1);
      await observeSelfX(page, 'predicted', 0, 2); // bỏ frame đang dở lúc phím D tới
      const both = await observeSelfX(page, 'predicted', 500, 10);
      expect(both.max - both.min, `A + D: x đứng yên (${JSON.stringify(both)})`).toBeLessThan(0.05);
    } finally {
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyA');
    }

    // CTL-02: giữ D rồi cửa sổ mất focus (`blur`) → client nhả mọi phím; đo trong trang theo từng frame. Bước dự đoán
    // cục bộ phải dừng; thay đổi do server sửa vị trí (`self.corrections` tăng, ví dụ server tụt sau vì máy quá tải)
    // không phải nhân vật còn chạy theo phím nên được tách riêng trong file đính kèm.
    const xBeforeHold = (await waitStanding(page)).predicted.x;
    await page.keyboard.down('KeyD');
    let trace: BlurSample[] = [];
    const probe = startLoadProbe();
    try {
      // Điều kiện trước: nhân vật đang thật sự chạy sang phải khi mất focus (không thì phép đo vô nghĩa).
      await expect
        .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: WAIT.stateMs })
        .toBeGreaterThan(xBeforeHold + 40);
      trace = await page.evaluate(async () => {
        const read = () => (window as DebugWindow).__DW_DEBUG__?.self ?? null;
        const t0 = performance.now();
        window.dispatchEvent(new Event('blur'));
        const out: BlurSample[] = [];
        // ≥ 900 ms VÀ ≥ 10 frame: trang bị bỏ đói CPU thì cửa sổ quan sát tự dài ra.
        while (performance.now() - t0 < 900 || out.length < 10) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const self = read();
          out.push({
            t: performance.now() - t0,
            x: self?.predicted.x ?? Number.NaN,
            serverX: self?.server.x ?? Number.NaN,
            corrections: self?.corrections ?? 0,
          });
        }
        return out;
      });
    } finally {
      await page.keyboard.up('KeyD');
    }
    const load = probe.stop();
    const stop = analyzeBlurTrace(trace);
    await attachJson(testInfo, 'blur-stop', { ...stop, load, trace });
    expect(trace.length).toBeGreaterThanOrEqual(10);
    await expectTiming(testInfo, 'NT1-35 dừng sau khi mất focus', LIMITS.blurStop, stop.localStopMs, { load });

    // CTL-05: cửa sổ Thông tin đang mở thì D không di chuyển (A-224); đóng bằng Esc thì di chuyển lại ngay.
    const info = page.getByTestId(TID.characterInfoWindow);
    await page.keyboard.press('KeyC');
    await expect(info).toBeVisible();
    const xOpen = (await waitStanding(page)).predicted.x;
    const nOpen = await keys.count('keydown', 'KeyD');
    await page.keyboard.down('KeyD');
    try {
      await keys.waitFor('keydown', 'KeyD', nOpen + 1);
      const locked = await observeSelfX(page, 'predicted', 600, 10);
      expect(Math.max(Math.abs(locked.max - xOpen), Math.abs(locked.min - xOpen))).toBeLessThan(0.5);
    } finally {
      await page.keyboard.up('KeyD');
    }
    await page.keyboard.press('Escape');
    await expect(info).toHaveCount(0);
    await page.keyboard.down('KeyD');
    try {
      await expect
        .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: WAIT.stateMs })
        .toBeGreaterThan(xOpen + 50);
    } finally {
      await page.keyboard.up('KeyD');
    }
  },
);
