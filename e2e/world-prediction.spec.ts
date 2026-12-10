// Đo dự đoán phía client (P1-42; NT1-23 phần tiêu chí của P1-42; QA WLD-11): 120 s đi lại ngẫu nhiên bằng bàn phím
// (chạy, đi bộ, nhảy, nhảy khi chạy, đứng) → số lần server sửa vị trí lệch hơn 2 px (`self.correctionsOver2Px`) ≤ 2.
// Chỉ chạy ở `pnpm test:perf` (tag `@perf`, Chromium, 1 worker, máy rảnh; QA-P1-12): số lần sửa phụ thuộc nhịp frame
// của trình duyệt, máy bận làm frame dồn nên không thuộc gate hành vi. Bước đi sinh từ PRNG có seed (ghi trong file
// đính kèm để chạy lại đúng chuỗi), giữ nhân vật trong đoạn x ∈ [180, 780] của `dawn_village` (nền phẳng, không hố,
// không portal, vùng chung của các spec không đếm người chơi).
import { expect, test } from './support/fixtures';
import { enterWorld, readDebug, selfOf, waitStanding } from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { randomWalk } from './support/random-walk';
import { PERF_TAG, recordPerf } from './support/sla';

const WALK_DURATION_MS = 120_000;
const CORRECTIONS_OVER_2PX_MAX = 2;
const BAND = { xMin: 180, xMax: 780 } as const;

test(
  '120 s đi lại ngẫu nhiên: không quá 2 lần sửa vị trí lệch > 2 px (P1-42)',
  { tag: PERF_TAG },
  async ({ page, request }, testInfo) => {
    test.setTimeout(300_000);
    await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 480, y: 512 }, namePrefix: 'Prd' });
    const probe = startLoadProbe();
    const walk = await randomWalk(page, WALK_DURATION_MS, BAND);
    await waitStanding(page); // snapshot cuối đã reconcile xong (dự đoán khớp server)
    const load = probe.stop();
    const frame = await readDebug(page);
    const self = selfOf(frame);
    const result = {
      ...walk,
      corrections: self.corrections,
      correctionsOver2Px: self.correctionsOver2Px,
      predicted: self.predicted,
      server: self.server,
      fps: frame.fps,
      pingMs: frame.pingMs,
      load,
    };
    await attachJson(testInfo, 'prediction-2min', result);
    await recordPerf(testInfo, {
      name: 'P1-42 số lần sửa vị trí > 2 px (120 s)',
      value: self.correctionsOver2Px,
      unit: 'lần',
      limit: CORRECTIONS_OVER_2PX_MAX,
      op: '<=',
      load,
      note: `tổng số lần sửa ${self.corrections}, seed ${walk.seed}, ${walk.moves} thao tác`,
    });
    expect(frame.connection).toBe('active');
    expect.soft(self.correctionsOver2Px, load.note).toBeLessThanOrEqual(CORRECTIONS_OVER_2PX_MAX);
  },
);
