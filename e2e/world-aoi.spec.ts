// E2E vùng quan tâm (NT1-26 phần trình duyệt; D-09; ARCHITECTURE.md mục 18): A đứng yên, B đứng cách 300 px trên đoạn
// nền phẳng không hố của `windy_meadow` (nền rắn y = 640 suốt x 0–2944, kiểm bằng lớp collision qua @dw/shared). B đi
// sang phải tới khi dx > 1200 → A nhận `entity:despawn` của B, B không còn trong `entities`, không còn điểm mini-map,
// view của B trả về pool; B quay lại tới dx < 1000 → đúng một `entity:spawn` mới; trong cả vòng mỗi eid có 1 despawn /
// 1 spawn; `textureCount` của A không đổi sau vòng. Mọi phép so đếm (views, textureCount) là tương đối và chỉ so giữa
// hai mẫu có cùng tập người chơi khác (ngoài B), chờ trong trang ≤ 10 s nếu khác (A-347). Chạy trên cả ba trình duyệt.
// Vùng đặt: A x 450, B x 750 → B đi tới khoảng x 1700 (xa vùng hố x 3648 và cổng x 0–64 của `windy_meadow`).
import type { Page } from '@playwright/test';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  despawnEids,
  entityByName,
  labelOf,
  readDebug,
  recordSocketFrames,
  selfOf,
  spawnedEntities,
  type DwDebugSnapshot,
  type SocketFrameLog,
} from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { assertFlatGround } from './support/map-ground';
import { selfSamples } from './support/motion';
import { pageWindow, releaseKeyWhenX } from './support/page-watch';
import { sharedNet } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { enterPair, openSecondOrigin, waitDespawnOf, waitSpawnOf } from './support/two-players';

const { AOI_RADIUS_X, AOI_HYSTERESIS_PX } = sharedNet;
const MAP = 'windy_meadow';
const A_X = 450;
const B_X = 750;
const GROUND_Y = 640;
const RESAMPLE_MS = 10_000;

test.afterAll(disconnectPlacementClient);

interface CountSample {
  textureCount: number;
  active: number;
  pooled: number;
  /** eid người chơi khác ngoài B, sắp xếp. */
  unrelated: string;
}

function sampleOf(d: DwDebugSnapshot, eidB: number): CountSample {
  const unrelated = d.entities
    .map((e) => e.eid)
    .filter((e) => e !== eidB)
    .sort((p, q) => p - q)
    .join(',');
  return { textureCount: d.textureCount, active: d.views.active, pooled: d.views.pooled, unrelated };
}

/**
 * Mẫu đếm khi không còn texture chờ sinh; nếu có `want`, chờ (trong trang, mỗi frame, ≤ 10 s) tới khi cùng tập người
 * chơi khác. Hết hạn → `comparable` false (bỏ phép so kèm chú thích).
 */
async function countSample(page: Page, eidB: number, want?: string): Promise<CountSample & { comparable: boolean }> {
  const comparable = await page
    .waitForFunction(
      ({ eid, target }) => {
        const d = (window as Window & { __DW_DEBUG__?: DwDebugSnapshot | null }).__DW_DEBUG__;
        if (d === null || d === undefined || d.views.pendingTextures !== 0) return false;
        const unrelated = d.entities
          .map((e) => e.eid)
          .filter((e) => e !== eid)
          .sort((p, q) => p - q)
          .join(',');
        return target === null || unrelated === target;
      },
      { eid: eidB, target: want ?? null },
      { polling: 'raf', timeout: RESAMPLE_MS },
    )
    .then(
      () => true,
      () => false,
    );
  return { ...sampleOf(await readDebug(page), eidB), comparable };
}

/** Tick của `world:snapshot` đầu tiên trang nhận sau frame thứ `index` (server phát spawn/despawn trước snapshot của tick). */
async function snapshotTickAfter(frames: SocketFrameLog, index: number): Promise<number> {
  let tick = Number.NaN;
  await expect
    .poll(
      () => {
        const snap = frames.received('world:snapshot').find((f) => f.index > index);
        const t = Array.isArray(snap?.args[0]) ? snap.args[0][0] : undefined;
        tick = typeof t === 'number' ? t : Number.NaN;
        return Number.isFinite(tick);
      },
      { timeout: WAIT.stateMs },
    )
    .toBe(true);
  return tick;
}

/** Vị trí server của chính trang (tuple self của `world:snapshot`) tại `tick`; thiếu đúng tick thì lấy tick gần nhất trước nó. */
async function serverXAtTick(frames: SocketFrameLog, tick: number): Promise<number> {
  let x = Number.NaN;
  await expect
    .poll(
      () => {
        const samples = selfSamples(frames);
        if (!samples.some((s) => s.tick >= tick)) return false;
        const at = samples.filter((s) => s.tick <= tick).pop();
        x = at?.x ?? Number.NaN;
        return Number.isFinite(x);
      },
      { timeout: WAIT.stateMs, message: `snapshot của B tới tick ${tick}` },
    )
    .toBe(true);
  return x;
}

async function dotsNear(page: Page, x: number): Promise<number> {
  const xs = await page
    .getByTestId(TID.hudMinimapPlayer)
    .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-world-x'))));
  return xs.filter((v) => Math.abs(v - x) <= 2).length;
}

test('NT1-26: B ra khỏi AOI (dx > 1200) → despawn, view về pool; quay lại (dx < 1000) → đúng 1 spawn; texture không đổi', async ({
  page,
  browser,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(300_000);
  assertFlatGround(MAP, A_X - 50, A_X + AOI_RADIUS_X + AOI_HYSTERESIS_PX + 400, GROUND_Y);
  const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
  const framesA = recordSocketFrames(page);
  const framesB = recordSocketFrames(pageB);
  const { a, b } = await enterPair(page, pageB, request, {
    a: { place: { mapId: MAP, x: A_X, y: GROUND_Y }, namePrefix: 'AoA' },
    b: { place: { mapId: MAP, x: B_X, y: GROUND_Y }, namePrefix: 'AoB' },
  });
  const labelB = labelOf(b);
  const spawn0 = await waitSpawnOf(framesA, labelB);
  const eidB = spawn0.eid;
  const xA = selfOf(await readDebug(page)).server.x;
  const withB = await countSample(page, eidB);
  const probe = startLoadProbe();

  // Ra khỏi AOI: B giữ D; trang B tự nhả phím khi vị trí SERVER của B đã qua mép despawn 100 px (máy bận có lúc server
  // bỏ input nên dự đoán đi trước server; nhả theo dự đoán thì B có thể dừng trước mép).
  const fromOut = framesA.frames.length;
  await releaseKeyWhenX(pageB, 'KeyD', '>', xA + AOI_RADIUS_X + AOI_HYSTERESIS_PX + 100, 'server');
  await pageB.keyboard.down('KeyD');
  const despawn = await waitDespawnOf(framesA, eidB, { fromIndex: fromOut, timeoutMs: WAIT.travelMs }).finally(() =>
    pageB.keyboard.up('KeyD'),
  );
  // dx đúng tại tick server phát despawn (snapshot đầu tiên A nhận sau frame despawn, vị trí server của B ở tick đó):
  // không phụ thuộc độ trễ đọc khi máy bận.
  const outTick = await snapshotTickAfter(framesA, despawn.index);
  const xBOut = await serverXAtTick(framesB, outTick);
  expect(xBOut - xA, `dx khi B bị despawn (tick ${outTick})`).toBeGreaterThan(AOI_RADIUS_X + AOI_HYSTERESIS_PX);
  await expect.poll(async () => entityByName(await readDebug(page), labelB)).toBeUndefined();
  await expect.poll(() => dotsNear(page, xBOut), { timeout: WAIT.stateMs }).toBe(0);
  const withoutB = await countSample(page, eidB, withB.unrelated);
  if (withoutB.comparable) {
    expect(withoutB.active, 'view của B rời khỏi danh sách đang dùng').toBe(withB.active - 1);
    expect(withoutB.pooled, 'view của B trả về pool').toBe(withB.pooled + 1);
  }

  // Quay lại: B giữ A; trang B tự nhả phím khi vị trí server của B đã vào trong mép spawn 100 px (dx < 900).
  const fromBack = framesA.frames.length;
  await releaseKeyWhenX(pageB, 'KeyA', '<', xA + AOI_RADIUS_X - 100, 'server');
  await pageB.keyboard.down('KeyA');
  const respawn = await waitSpawnOf(framesA, labelB, { fromIndex: fromBack, timeoutMs: WAIT.travelMs }).finally(() =>
    pageB.keyboard.up('KeyA'),
  );
  const backTick = await snapshotTickAfter(framesA, respawn.frame.index);
  const xBBack = await serverXAtTick(framesB, backTick);
  expect(respawn.eid).toBe(eidB);
  expect(xBBack - xA, `dx khi B vào lại (tick ${backTick})`).toBeLessThanOrEqual(AOI_RADIUS_X);
  await pageWindow(page, 1_000, 20); // dao động quanh mép không được sinh thêm cặp spawn/despawn
  const after = framesA.frames.filter((f) => f.index >= fromOut && f.dir === 'received');
  const spawns = after.filter((f) => f.event === 'entity:spawn' && spawnedEntities(f).some((e) => e.eid === eidB));
  const despawns = after.filter((f) => f.event === 'entity:despawn' && despawnEids(f).includes(eidB));
  const back = await countSample(page, eidB, withB.unrelated);
  const load = probe.stop();
  await attachJson(testInfo, 'aoi-round', {
    xA,
    xBOut,
    xBBack,
    despawnAt: despawn.at,
    respawnAt: respawn.frame.at,
    spawns: spawns.length,
    despawns: despawns.length,
    counts: { withB, withoutB, back },
    labels: { a: labelOf(a), b: labelB },
    load,
  });
  expect(spawns.length, 'spawn của B trong vòng').toBe(1);
  expect(despawns.length, 'despawn của B trong vòng').toBe(1);
  await expect.poll(async () => entityByName(await readDebug(page), labelB)?.eid).toBe(eidB);
  if (back.comparable) {
    expect(back.textureCount, 'textureCount sau vòng (tương đối)').toBe(withB.textureCount);
    expect(back.active + back.pooled).toBe(withB.active + withB.pooled);
  } else {
    testInfo.annotations.push({ type: 'count-skip', description: 'tập người chơi khác đổi quá hạn chờ, bỏ so đếm' });
  }
});
