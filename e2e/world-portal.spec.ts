// E2E chuyển map (P1-30, P1-40; NT1-19, NT1-20; QA WLD-05, 08, 09, 10; AC-13). Ba test riêng:
// (a) lần đầu qua portal `dawn_village` → `windy_meadow`: chưa tải `windy_meadow.tmj` trước khi chạm portal,
//     `fadeInDoneAt − mapEnterAt ≤ 2 s` (`__DW_DEBUG__.transition`, đồng hồ trong trang), không gửi `move:input` nào từ
//     `map:enter` tới ack ok của `map:ready` (D-29, thứ tự trong trang), HUD đổi tên map, nhạc nền theo map mới;
// (b) 10 vòng qua lại: số texture không tăng, không có phản hồi 4xx/5xx, không có frame `kicked`/`error`;
// (c) rơi xuống hố của `windy_meadow` (A-214) → `map:enter { reason: 'respawn' }` cùng khu, về spawn mặc định.
// Vị trí đặt sẵn trong DB test sát portal/hố để không phụ thuộc thời gian đi bộ qua cả map.
import { expect, test, type Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import type { MapId } from '../packages/shared/src/map/map-registry';
import { disconnectPlacementClient } from './support/db';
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
import { attachJson, startLoadProbe } from './support/machine-load';
import { TID } from './support/test-ids';

const NEAR_PORTAL = { mapId: 'dawn_village', x: 3600, y: 512, facing: 'RIGHT' } as const; // portal x 3776–3840
const NEAR_PIT = { mapId: 'windy_meadow', x: 3630, y: 544 } as const; // hố x 3648–3744 (A-214)
const PIT_LEFT_X = 3648;
const TRANSITION_MAX_MS = 2_000; // NT1-19, trên localhost
const ROUND_TRIPS = 10;
const ALLOWED_C2S = ['move:input', 'map:ready', 'time:ping'];

test.skip(({ browserName }) => browserName !== 'chromium', 'Spec nặng chỉ chạy trên Chromium (T4)');
test.describe.configure({ timeout: 240_000 });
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
      30_000,
    );
  } finally {
    await page.keyboard.up(key);
  }
}

/** Số texture sau khi đã ổn định (hai lần đọc cách nhau 250 ms bằng nhau). */
async function stableTextureCount(page: Page): Promise<number> {
  let last = (await readDebug(page)).textureCount;
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(250);
    const next = (await readDebug(page)).textureCount;
    if (next === last) return next;
    last = next;
  }
  return last;
}

function isOkAck(frame: SocketFrame): boolean {
  const res = frame.args[0];
  return isRecord(res) && res.ok === true;
}

test('(a) lần đầu qua portal: tải .tmj lười, ≤ 2 s tới fade-in xong, không có move:input trong LOADING', async ({
  page,
  request,
}, testInfo) => {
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
  const t = arrived.transition;
  const transitionMs = (t.fadeInDoneAt ?? Number.NaN) - (t.mapEnterAt ?? Number.NaN);
  await attachJson(testInfo, 'portal-first-crossing', { ...t, transitionMs, limitMs: TRANSITION_MAX_MS, load });
  expect(transitionMs, load.note).toBeLessThanOrEqual(TRANSITION_MAX_MS);
  expect(tmj('windy_meadow').length).toBeGreaterThan(0);

  const enter = frames.received('map:enter').find((f) => payloadOf(f).reason === 'portal');
  expect(enter, 'không nhận map:enter { reason: portal }').toBeDefined();
  if (enter === undefined) return;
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
  // Phím D là thao tác đầu tiên (A-217) → âm thanh mở khoá, nhạc nền theo thuộc tính `music` của map mới.
  await expect.poll(async () => (await readDebug(page)).audio).toMatchObject({ unlocked: true, music: 'bgm_meadow' });
});

test('(b) 10 vòng qua lại: textureCount không tăng, không 4xx/5xx, không kicked/error', async ({
  page,
  request,
}, testInfo) => {
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { place: NEAR_PORTAL, namePrefix: 'Rnd' });
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  const series: { leg: number; mapId: string; textureCount: number; transitionMs: number | null }[] = [];
  const record = async (leg: number, frame: DwDebugSnapshot): Promise<void> => {
    const t = frame.transition;
    const transitionMs = t.fadeInDoneAt !== null && t.mapEnterAt !== null ? t.fadeInDoneAt - t.mapEnterAt : null;
    series.push({ leg, mapId: frame.map?.mapId ?? '', textureCount: await stableTextureCount(page), transitionMs });
  };
  const probe = startLoadProbe();
  await record(0, await readDebug(page));
  for (let trip = 1; trip <= ROUND_TRIPS; trip += 1) {
    await record(trip * 2 - 1, await crossPortal(page, 'KeyD', 'windy_meadow'));
    await record(trip * 2, await crossPortal(page, 'KeyA', 'dawn_village'));
  }
  const load = probe.stop();
  await attachJson(testInfo, 'round-trips', { series, failed, load });

  const firstDawn = series[0]?.textureCount;
  const firstWindy = series[1]?.textureCount;
  const lastWindy = series[ROUND_TRIPS * 2 - 1]?.textureCount;
  const lastDawn = series[ROUND_TRIPS * 2]?.textureCount;
  expect(series.map((s) => s.mapId)).toEqual(
    Array.from({ length: ROUND_TRIPS * 2 + 1 }, (_, i) => (i % 2 === 0 ? 'dawn_village' : 'windy_meadow')),
  );
  expect(lastDawn).toBe(firstDawn); // NT1-20: sau 10 vòng số texture không tăng
  expect(lastWindy).toBe(firstWindy);
  expect(failed).toEqual([]); // WLD-10: không có 404 (hay lỗi HTTP nào) khi qua lại
  expect(frames.received('kicked')).toHaveLength(0);
  expect(frames.received('error')).toHaveLength(0);
  expect((await readDebug(page)).socketErrors).toBe(0);
});

test('(c) rơi xuống hố windy_meadow → map:enter respawn cùng khu, về spawn mặc định (336, 640)', async ({
  page,
  request,
}, testInfo) => {
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { place: NEAR_PIT, namePrefix: 'Fal' });
  const login = frames.received('map:enter')[0];
  expect(login).toBeDefined();
  if (login === undefined) return;
  const loginPayload = payloadOf(login);
  expect(loginPayload).toMatchObject({ mapId: 'windy_meadow', reason: 'login' });
  const before = await readDebug(page);

  const from = frames.frames.length;
  // Giữ D tới khi cả hộp va chạm đã qua mép hố (x > 3648 + 10) rồi nhả: nhân vật tự rơi, không còn phím nào được giữ
  // khi respawn nên sau khi gate mở nó đứng yên đúng ở spawn (không phụ thuộc độ trễ nhả phím trên máy bận).
  await page.keyboard.down('KeyD');
  try {
    await waitForDebug(page, (d) => (d.self?.predicted.x ?? 0) > PIT_LEFT_X + 14, 'đi tới hố', 10_000);
  } finally {
    await page.keyboard.up('KeyD');
  }
  const respawn = await frames.waitForReceived('map:enter', (f) => payloadOf(f).reason === 'respawn', {
    fromIndex: from,
    timeoutMs: 15_000,
  });
  expect(payloadOf(respawn)).toMatchObject({
    mapId: 'windy_meadow',
    instanceId: loginPayload.instanceId, // D-38: respawn giữ nguyên khu
    spawn: { x: 336, y: 640, facing: 'right' },
  });
  const after = await waitForDebug(
    page,
    (d) => isInWorld(d) && d.transition.count === before.transition.count + 1,
    'respawn xong',
    15_000,
  );
  const self = selfOf(after).predicted;
  await attachJson(testInfo, 'respawn', { transition: after.transition, self, map: after.map });
  expect(after.map).toEqual({ mapId: 'windy_meadow', instanceId: loginPayload.instanceId });
  expect(Math.abs(self.x - 336)).toBeLessThanOrEqual(1);
  expect(Math.abs(self.y - 640)).toBeLessThanOrEqual(1);
});
