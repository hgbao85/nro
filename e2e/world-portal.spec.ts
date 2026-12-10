// E2E chuyển map (P1-30, P1-40; NT1-19, NT1-20; QA WLD-05, 08, 09, 10; AC-13), chạy trên cả ba trình duyệt:
// (a) lần đầu qua portal `dawn_village` → `windy_meadow`: chưa tải `windy_meadow.tmj` trước khi chạm portal,
//     `fadeInDoneAt − mapEnterAt` (`__DW_DEBUG__.transition`, đồng hồ trong trang), không gửi `move:input` nào từ
//     `map:enter` tới ack ok của `map:ready` (D-29, thứ tự trong trang), HUD đổi tên map, nhạc nền theo map mới;
// (b) 10 vòng qua lại: số texture không tăng (so tương đối, chỉ giữa hai mẫu có cùng tập người chơi khác, A-347;
//     `textureCount` gồm 32 canvas nameplate cấp sẵn từ M4, A-306), không có phản hồi 4xx/5xx, không `kicked`/`error`;
// (c) rơi xuống hố của `windy_meadow` (A-214) → `map:enter { reason: 'respawn' }` cùng khu, về spawn mặc định.
// Thời gian qua cổng ≤ 2 s (NT1-19) chỉ kiểm ở `pnpm test:perf` (tag `@sla`); gate kiểm hành vi với giới hạn chống treo.
// Vị trí đặt sẵn trong DB test sát portal/hố để không phụ thuộc thời gian đi bộ qua cả map.
import type { Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import type { MapId } from '../packages/shared/src/map/map-registry';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  installPageSocketOrder,
  isInWorld,
  payloadOf,
  readDebug,
  readPageSocketOrder,
  recordSocketFrames,
  selfOf,
  waitForDebug,
  type DwDebugSnapshot,
  type SocketFrame,
} from './support/game';
import { isRecord } from './support/json';
import { attachJson, median, startLoadProbe } from './support/machine-load';
import { releaseKeyWhenX } from './support/page-watch';
import { hasWebAudio } from './support/settings';
import { expectTiming, LIMITS, SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';

const NEAR_PORTAL = { mapId: 'dawn_village', x: 3600, y: 512, facing: 'RIGHT' } as const; // portal x 3776–3840
const NEAR_PIT = { mapId: 'windy_meadow', x: 3630, y: 544 } as const; // hố x 3648–3744 (A-214)
const PIT_LEFT_X = 3648;
const ROUND_TRIPS = 10;
const ALLOWED_C2S = ['move:input', 'map:ready', 'time:ping'];

test.afterAll(disconnectPlacementClient);

/** Giữ phím tới khi đã sang `target`, fade-in xong và gate mở; luôn nhả phím. */
async function crossPortal(page: Page, key: 'KeyD' | 'KeyA', target: MapId): Promise<DwDebugSnapshot> {
  const count = (await readDebug(page)).transition.count;
  await page.keyboard.down(key);
  try {
    return await waitForDebug(
      page,
      (d) => d.transition.count > count && d.map?.mapId === target && isInWorld(d),
      `qua portal tới ${target}`,
      WAIT.travelMs,
    );
  } finally {
    await page.keyboard.up(key);
  }
}

function transitionMsOf(frame: DwDebugSnapshot): number {
  const t = frame.transition;
  return (t.fadeInDoneAt ?? Number.NaN) - (t.mapEnterAt ?? Number.NaN);
}

interface TextureSample {
  textureCount: number;
  /** eid người chơi khác lúc đọc (sắp xếp, nối bằng dấu phẩy): texture của họ nằm trong `textureCount`. */
  others: string;
  /** false = trong hạn chờ không có lúc ổn định (hoặc không có lúc cùng tập người khác với mẫu cần so). */
  comparable: boolean;
}

/**
 * Chờ trong trang tới khi số texture ổn định: không còn texture chờ sinh, `textureCount` và tập người chơi khác không
 * đổi trong ≥ 250 ms và ≥ 3 frame; nếu có `want` thì tập người khác phải bằng `want` (A-347). Hết hạn → `comparable`
 * false (mẫu vẫn được ghi, phép so bị bỏ qua kèm chú thích).
 */
async function textureSample(page: Page, want?: string): Promise<TextureSample> {
  const settled = await page
    .waitForFunction(
      (target) => {
        type W = Window & {
          __DW_DEBUG__?: DwDebugSnapshot | null;
          __e2eTexSettle?: { key: string; since: number; frames: number };
        };
        const w = window as W;
        const d = w.__DW_DEBUG__;
        if (d === null || d === undefined) return false;
        const others = d.entities
          .map((e) => e.eid)
          .sort((p, q) => p - q)
          .join(',');
        const key = `${d.textureCount}|${others}|${d.views.pendingTextures}`;
        const now = performance.now();
        const prev = w.__e2eTexSettle;
        if (prev === undefined || prev.key !== key) {
          w.__e2eTexSettle = { key, since: now, frames: 0 };
          return false;
        }
        prev.frames += 1;
        const stable = d.views.pendingTextures === 0 && now - prev.since >= 250 && prev.frames >= 3;
        return stable && (target === null || others === target);
      },
      want ?? null,
      { polling: 'raf', timeout: want === undefined ? 20_000 : 10_000 },
    )
    .then(
      () => true,
      () => false,
    );
  const d = await readDebug(page);
  const others = d.entities
    .map((e) => e.eid)
    .sort((p, q) => p - q)
    .join(',');
  return { textureCount: d.textureCount, others, comparable: settled };
}

function isOkAck(frame: SocketFrame): boolean {
  const res = frame.args[0];
  return isRecord(res) && res.ok === true;
}

test(
  '(a) lần đầu qua portal: tải .tmj lười, fade-in xong (≤ 2 s ở perf), không có move:input trong LOADING',
  { tag: SLA_TAG },
  async ({ page, request }, testInfo) => {
    test.setTimeout(240_000);
    await installPageSocketOrder(page);
    const frames = recordSocketFrames(page);
    const urls: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    await enterWorld(page, request, { place: NEAR_PORTAL, namePrefix: 'Ptl' });
    const tmj = (mapId: MapId): string[] => urls.filter((u) => u.includes(mapId) && /\.tmj([?#]|$)/.test(u));
    expect(tmj('dawn_village').length).toBeGreaterThan(0);
    expect(tmj('windy_meadow')).toEqual([]); // NT1-20: ở dawn_village không có request tới windy_meadow.tmj

    const probe = startLoadProbe();
    const arrived = await crossPortal(page, 'KeyD', 'windy_meadow');
    const load = probe.stop();
    const transitionMs = transitionMsOf(arrived);
    await attachJson(testInfo, 'portal-first-crossing', { ...arrived.transition, transitionMs, load });
    await expectTiming(
      testInfo,
      'NT1-19 qua cổng lần đầu (map:enter → fade-in xong)',
      LIMITS.portalFade,
      transitionMs,
      {
        load,
      },
    );
    expect(tmj('windy_meadow').length).toBeGreaterThan(0);

    const enter = await frames.waitForReceived('map:enter', (f) => payloadOf(f).reason === 'portal');
    expect(payloadOf(enter)).toMatchObject({ mapId: 'windy_meadow', spawn: { x: 208, y: 640, facing: 'right' } });
    // WLD-09: client chỉ gửi input, map:ready, time:ping; server tự phát hiện portal.
    const sentEvents = new Set(frames.frames.filter((f) => f.dir === 'sent' && f.type === 'event').map((f) => f.event));
    expect([...sentEvents].filter((e) => e === null || !ALLOWED_C2S.includes(e))).toEqual([]);

    // D-29, WLD-08: theo thứ tự JS của trang, không có move:input nào từ lúc nhận map:enter tới ack ok của map:ready.
    const order = await readPageSocketOrder(page);
    const enterAt = order.findIndex(
      (f) => f.dir === 'received' && f.event === 'map:enter' && payloadOf(f).reason === 'portal',
    );
    expect(enterAt).toBeGreaterThanOrEqual(0);
    const readyIds = new Set(
      order.filter((f) => f.index > enterAt && f.dir === 'sent' && f.event === 'map:ready').map((f) => f.ackId),
    );
    const ack = order.find((f) => f.index > enterAt && f.type === 'ack' && readyIds.has(f.ackId) && isOkAck(f));
    expect(ack, 'không thấy ack ok của map:ready').toBeDefined();
    const leaked = order.filter(
      (f) => f.index > enterAt && f.index < (ack?.index ?? enterAt) && f.dir === 'sent' && f.event === 'move:input',
    );
    expect(leaked).toEqual([]);

    const mapName = page.getByTestId(TID.hudMapName);
    await expect(mapName).toHaveAttribute('data-map-id', 'windy_meadow');
    await expect(mapName).toHaveText(vi.maps.windy_meadow);
    // Phím D là thao tác đầu tiên (A-217) → âm thanh mở khoá, nhạc nền theo thuộc tính `music` của map mới (trình duyệt
    // không có Web Audio thì bỏ phần này, A-350).
    if (await hasWebAudio(page)) {
      await expect
        .poll(async () => (await readDebug(page)).audio)
        .toMatchObject({ unlocked: true, music: 'bgm_meadow' });
    }
  },
);

test(
  '(b) 10 vòng qua lại: textureCount không tăng, không 4xx/5xx, không kicked/error',
  { tag: SLA_TAG },
  async ({ page, request }, testInfo) => {
    test.setTimeout(600_000);
    const frames = recordSocketFrames(page);
    await enterWorld(page, request, { place: NEAR_PORTAL, namePrefix: 'Rnd' });
    const failed: string[] = [];
    page.on('response', (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    });
    type Leg = TextureSample & { leg: number; mapId: string; transitionMs: number | null };
    const series: Leg[] = [];
    const record = async (leg: number, frame: DwDebugSnapshot, matchWith?: Leg): Promise<void> => {
      const ms = transitionMsOf(frame);
      const sample = await textureSample(page, matchWith?.others);
      series.push({ leg, mapId: frame.map?.mapId ?? '', transitionMs: Number.isFinite(ms) ? ms : null, ...sample });
    };
    const probe = startLoadProbe();
    await record(0, await readDebug(page));
    for (let trip = 1; trip <= ROUND_TRIPS; trip += 1) {
      const last = trip === ROUND_TRIPS;
      await record(trip * 2 - 1, await crossPortal(page, 'KeyD', 'windy_meadow'), last ? series[1] : undefined);
      await record(trip * 2, await crossPortal(page, 'KeyA', 'dawn_village'), last ? series[0] : undefined);
    }
    const load = probe.stop();
    await attachJson(testInfo, 'round-trips', { series, failed, load });

    expect(series.map((s) => s.mapId)).toEqual(
      Array.from({ length: ROUND_TRIPS * 2 + 1 }, (_, i) => (i % 2 === 0 ? 'dawn_village' : 'windy_meadow')),
    );
    // NT1-20: sau 10 vòng số texture không tăng — so tương đối giữa hai mẫu có cùng tập người chơi khác (A-347).
    for (const [first, last] of [
      [series[0], series[ROUND_TRIPS * 2]],
      [series[1], series[ROUND_TRIPS * 2 - 1]],
    ] as const) {
      if (first === undefined || last === undefined) throw new Error('thiếu mẫu texture');
      if (first.comparable && last.comparable) expect(last.textureCount, `${last.mapId}`).toBe(first.textureCount);
      else
        testInfo.annotations.push({ type: 'texture-skip', description: `${last.mapId}: không có mẫu ổn định để so` });
    }
    expect(failed).toEqual([]); // WLD-10: không có 404 (hay lỗi HTTP nào) khi qua lại
    expect(frames.received('kicked')).toHaveLength(0);
    // `error` RATE_LIMITED của `move:input`: server bị bỏ đói CPU nhận input thành đợt vượt token bucket (D-35, phụ thuộc
    // tốc độ máy, A-349) — ghi chú thích, không tính; mọi `error` khác làm test đỏ.
    const socketErrors = (await readDebug(page)).socketErrors;
    await expect.poll(() => frames.received('error').length, { timeout: WAIT.stateMs }).toBe(socketErrors);
    const isInputRate = (f: SocketFrame) =>
      isRecord(f.args[0]) && f.args[0].code === 'RATE_LIMITED' && f.args[0].event === 'move:input';
    const inputRate = frames.received('error').filter(isInputRate).length;
    if (inputRate > 0) testInfo.annotations.push({ type: 'input-rate-limited', description: `${inputRate} lần` });
    expect(frames.received('error').filter((f) => !isInputRate(f))).toEqual([]);
    // NT1-19 áp cho mọi lần qua cổng: lần chậm nhất trong 20 lượt.
    const legs = series.flatMap((s) => (s.leg > 0 && s.transitionMs !== null ? [s.transitionMs] : []));
    expect(legs).toHaveLength(ROUND_TRIPS * 2);
    await expectTiming(testInfo, 'NT1-19 qua cổng, 20 lượt (chậm nhất)', LIMITS.portalFade, Math.max(...legs), {
      load,
      samples: legs.map((x) => Math.round(x)),
      note: `trung vị ${Math.round(median(legs))} ms`,
    });
  },
);

test('(c) rơi xuống hố windy_meadow → map:enter respawn cùng khu, về spawn mặc định (336, 640)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { place: NEAR_PIT, namePrefix: 'Fal' });
  const login = await frames.waitForReceived('map:enter');
  const loginPayload = payloadOf(login);
  expect(loginPayload).toMatchObject({ mapId: 'windy_meadow', reason: 'login' });
  const before = await readDebug(page);

  const from = frames.frames.length;
  // Giữ D; NGAY frame cả hộp va chạm đã qua mép hố (x > 3648 + 14), trang tự phát `keyup` (QA-P1-12: không chờ vòng đi
  // về của Playwright, máy bận có thể trễ vài giây và nhân vật còn chạy khi đã hồi sinh). Nhân vật rơi thẳng, không còn
  // phím nào được giữ khi respawn, nên sau khi gate mở nó đứng yên đúng ở spawn.
  await releaseKeyWhenX(page, 'KeyD', '>', PIT_LEFT_X + 14);
  await page.keyboard.down('KeyD');
  let respawn: SocketFrame;
  try {
    respawn = await frames.waitForReceived('map:enter', (f) => payloadOf(f).reason === 'respawn', {
      fromIndex: from,
      timeoutMs: WAIT.travelMs,
    });
  } finally {
    await page.keyboard.up('KeyD');
  }
  expect(payloadOf(respawn)).toMatchObject({
    mapId: 'windy_meadow',
    instanceId: loginPayload.instanceId, // D-38: respawn giữ nguyên khu
    spawn: { x: 336, y: 640, facing: 'right' },
  });
  const after = await waitForDebug(
    page,
    (d) => isInWorld(d) && d.transition.count === before.transition.count + 1,
    'respawn xong',
    WAIT.travelMs,
  );
  const self = selfOf(after).predicted;
  await attachJson(testInfo, 'respawn', { transition: after.transition, self, map: after.map });
  expect(after.map).toEqual({ mapId: 'windy_meadow', instanceId: loginPayload.instanceId });
  expect(Math.abs(self.x - 336)).toBeLessThanOrEqual(1);
  expect(Math.abs(self.y - 640)).toBeLessThanOrEqual(1);
});
