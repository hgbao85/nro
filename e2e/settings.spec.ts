// E2E cửa sổ Cài đặt (P1-46; NT1-34 phần âm lượng, NT1-51 (a); D-26, D-45; C6; A-310):
// - Phím O, nút `hud-btn-settings` và mục cùng id trong `touch-menu` mở cùng một cửa sổ; thanh nhạc chỉ đổi
//   `audio.musicVolume`/`musicGain`, thanh hiệu ứng chỉ đổi `sfxVolume`/`sfxGain`; tải lại trang + vào lại giữ cả hai giá
//   trị (localStorage `dw:settings`); chế độ điều khiển `mobile` trên desktop hiện `joystick`/`btn-jump`, `pc` ẩn.
// - Tắt "hiện tên và cấp" → nameplate của mình và của B đều ẩn.
// - Thoát: "Về chọn nhân vật" → màn Chọn nhân vật, "Đăng xuất" → Đăng nhập kèm `LOGGED_OUT`; mỗi lần B nhận
//   `entity:despawn` của A; độ trễ từ gói `41/game` của A đo bằng mốc Date.now() mỗi trang tự ghi
//   (support/page-socket-log.ts), ≤ 1 s (D-26) chỉ kiểm ở `pnpm test:perf` (tag `@sla`, QA-P1-12).
// - NT1-51 (a) (lặp theo `DW_REPEAT`): A đứng yên ở `windy_meadow`, đăng xuất, đăng nhập lại, cùng nhân vật →
//   `session.resumed === false`, `session.enter.mapId === 'windy_meadow'`, spawn lệch ≤ 32 px so với `self.server`
//   trước khi thoát.
// - Đăng xuất lỗi (route 503): `settings-error`, đóng cửa sổ → `game-error` có `game-retry` + `game-back`; Thử lại nối
//   lại được.
// Chạy trên cả ba trình duyệt. Vùng đặt: `windy_meadow` x 2300–2900 (nền phẳng).
import type { Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  despawnEids,
  enterWorld,
  entityByName,
  holdKey,
  installPageSocketOrder,
  labelOf,
  loginAndPlay,
  playFromCharacterSelect,
  readDebug,
  readPageSocketOrder,
  recordSocketFrames,
  selfOf,
  waitForDebug,
  waitStanding,
  type SocketFrameLog,
} from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { repeatSuffixes } from './support/repeat';
import {
  closeSettings,
  logoutViaSettings,
  openSettingsWithKey,
  readAudio,
  readStoredSettings,
  setVolume,
  skipWithoutWebAudio,
} from './support/settings';
import { expectTiming, LIMITS, SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { enterPair, openSecondOrigin, waitDespawnOf, waitForPartner, waitSpawnOf } from './support/two-players';
import { reloadApp } from './support/ui';

const MAP = 'windy_meadow';
const Y = 640;
const RESUME_MAX_PX = 32; // NT1-51: ≤ 1 tile

test.afterAll(disconnectPlacementClient);

/** Phần trăm mới khác giá trị đang có (để chắc chắn có thay đổi). */
function other(current: number, wanted: number): number {
  return Math.round(current * 100) === wanted ? wanted + 7 : wanted;
}

test('O, nút HUD, mục menu cảm ứng mở Cài đặt; hai thanh âm lượng đổi đúng kênh và giữ sau khi tải lại; chế độ điều khiển', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(420_000);
  await skipWithoutWebAudio(page); // hai thanh âm lượng đổi gain thật của Web Audio (A-350)
  await enterWorld(page, request, { place: { mapId: MAP, x: 2300, y: Y }, namePrefix: 'Set' });
  await openSettingsWithKey(page); // phím O cũng là thao tác đầu tiên: mở khoá âm thanh (A-217)
  await closeSettings(page);
  await page.getByTestId(TID.hudBtnSettings).click();
  await expect(page.getByTestId(TID.settingsWindow)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TID.settingsWindow)).toHaveCount(0);
  await expect.poll(async () => (await readAudio(page)).unlocked).toBe(true);
  await expect.poll(async () => (await readAudio(page)).musicGain).not.toBeNull();

  await openSettingsWithKey(page);
  const a0 = await readAudio(page);
  const music = other(a0.musicVolume, 30);
  await setVolume(page, TID.settingsMusicVolume, music);
  await expect.poll(async () => (await readAudio(page)).musicVolume).toBeCloseTo(music / 100, 6);
  // Gain tiến dần tới đích (setTargetAtTime): chờ tới đích rồi mới đọc, để không chụp giữa chừng (QA-P1-12).
  await expect.poll(async () => (await readAudio(page)).musicGain ?? Number.NaN).toBeCloseTo(music / 100, 2);
  const a1 = await readAudio(page);
  expect(a1.sfxVolume, 'thanh nhạc không đổi âm lượng hiệu ứng').toBe(a0.sfxVolume);
  expect(a1.sfxGain ?? Number.NaN, 'thanh nhạc không đổi gain hiệu ứng').toBeCloseTo(a0.sfxGain ?? Number.NaN, 4);
  const sfx = other(a1.sfxVolume, 60);
  await setVolume(page, TID.settingsSfxVolume, sfx);
  await expect.poll(async () => (await readAudio(page)).sfxVolume).toBeCloseTo(sfx / 100, 6);
  await expect.poll(async () => (await readAudio(page)).sfxGain ?? Number.NaN).toBeCloseTo(sfx / 100, 2);
  const a2 = await readAudio(page);
  expect(a2.musicVolume, 'thanh hiệu ứng không đổi âm lượng nhạc').toBe(a1.musicVolume);
  expect(a2.musicGain ?? Number.NaN, 'thanh hiệu ứng không đổi gain nhạc').toBeCloseTo(music / 100, 2);
  expect(await readStoredSettings(page)).toMatchObject({ musicVolume: music / 100, sfxVolume: sfx / 100 });

  // Chế độ điều khiển đổi ngay: mobile hiện điều khiển cảm ứng trên desktop; mục Cài đặt của menu cảm ứng mở cửa sổ.
  await page.getByTestId(TID.settingsControlModeMobile).check();
  await expect(page.getByTestId(TID.hud)).toHaveAttribute('data-touch-mode', 'true');
  await expect(page.getByTestId(TID.joystick)).toBeVisible();
  await expect(page.getByTestId(TID.btnJump)).toBeVisible();
  await closeSettings(page);
  await page.getByTestId(TID.btnMenu).click();
  await page.getByTestId(TID.touchMenu).getByTestId(TID.hudBtnSettings).click();
  await expect(page.getByTestId(TID.settingsWindow)).toBeVisible();
  await page.getByTestId(TID.settingsControlModePc).check();
  await expect(page.getByTestId(TID.hud)).toHaveAttribute('data-touch-mode', 'false');
  for (const id of [TID.joystick, TID.btnJump, TID.btnMenu]) await expect(page.getByTestId(id), id).toHaveCount(0);
  await closeSettings(page);

  // D-45: tải lại trang, vào lại cùng nhân vật → hai giá trị còn nguyên.
  await reloadApp(page);
  await playFromCharacterSelect(page);
  const after = await readAudio(page);
  await attachJson(testInfo, 'audio', { a0, a1, a2, afterReload: after, stored: await readStoredSettings(page) });
  expect(after.musicVolume).toBeCloseTo(music / 100, 6);
  expect(after.sfxVolume).toBeCloseTo(sfx / 100, 6);
  await openSettingsWithKey(page);
  await expect(page.getByTestId(TID.settingsMusicVolume)).toHaveValue(String(music));
  await expect(page.getByTestId(TID.settingsSfxVolume)).toHaveValue(String(sfx));
  await expect(page.getByTestId(TID.settingsControlModePc)).toBeChecked();
});

test('Tắt "hiện tên và cấp" → nameplate của mình và của B ẩn; bật lại → hiện', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
  const { b } = await enterPair(page, pageB, request, {
    a: { place: { mapId: MAP, x: 2450, y: Y }, namePrefix: 'NpA' },
    b: { place: { mapId: MAP, x: 2650, y: Y }, namePrefix: 'NpB' },
  });
  const labelB = labelOf(b);
  const visible = async (): Promise<[boolean, boolean | undefined]> => {
    const d = await readDebug(page);
    return [selfOf(d).nameplateVisible, entityByName(d, labelB)?.nameplateVisible];
  };
  await expect.poll(visible).toEqual([true, true]);
  await openSettingsWithKey(page);
  const box = page.getByTestId(TID.settingsShowNames);
  await box.uncheck();
  await expect.poll(visible).toEqual([false, false]);
  expect(await readStoredSettings(page)).toMatchObject({ showNames: false });
  await box.check();
  await expect.poll(visible).toEqual([true, true]);
});

/**
 * Độ trễ từ gói `41/game` cuối cùng của A tới frame `entity:despawn` của `eid` ở B, theo mốc Date.now() mà mỗi trang
 * tự ghi (support/page-socket-log.ts). Chờ hành vi trước (frame Playwright), rồi mới đọc log trong trang.
 */
async function exitDespawnMs(
  pageA: Page,
  pageB: Page,
  framesA: SocketFrameLog,
  framesB: SocketFrameLog,
  eid: number,
  from: { a: number; b: number },
): Promise<number> {
  await framesA.waitFor((f) => f.dir === 'sent' && f.type === 'disconnect', 'gói 41/game của A', {
    fromIndex: from.a,
    timeoutMs: WAIT.stateMs,
  });
  await waitDespawnOf(framesB, eid, { fromIndex: from.b, timeoutMs: WAIT.stateMs });
  const bye = (await readPageSocketOrder(pageA, 'wall'))
    .filter((f) => f.dir === 'sent' && f.type === 'disconnect')
    .pop();
  const despawn = (await readPageSocketOrder(pageB, 'wall'))
    .filter((f) => f.dir === 'received' && f.event === 'entity:despawn' && despawnEids(f).includes(eid))
    .pop();
  if (bye === undefined || despawn === undefined)
    throw new Error('thiếu 41/game của A hoặc despawn ở B trong log trang');
  return despawn.at - bye.at;
}

test(
  'Thoát trong Cài đặt: "Về chọn nhân vật" và "Đăng xuất" → B thấy A biến mất (≤ 1 s sau 41/game ở perf)',
  { tag: SLA_TAG },
  async ({ page, browser, request, baseURL }, testInfo) => {
    test.setTimeout(360_000);
    const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
    await installPageSocketOrder(page);
    await installPageSocketOrder(pageB);
    const framesA = recordSocketFrames(page);
    const framesB = recordSocketFrames(pageB);
    const { a } = await enterPair(page, pageB, request, {
      a: { place: { mapId: MAP, x: 2550, y: Y }, namePrefix: 'ExA' },
      b: { place: { mapId: MAP, x: 2750, y: Y }, namePrefix: 'ExB' },
    });
    const labelA = labelOf(a);
    const probe = startLoadProbe();
    let spawn = await waitSpawnOf(framesB, labelA);
    let from = { a: framesA.frames.length, b: framesB.frames.length };
    await openSettingsWithKey(page);
    await page.getByTestId(TID.settingsToCharacterSelect).click();
    await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();
    const toSelectMs = await exitDespawnMs(page, pageB, framesA, framesB, spawn.eid, from);

    await playFromCharacterSelect(page);
    spawn = await waitSpawnOf(framesB, labelA, { fromIndex: from.b });
    await waitForPartner(pageB, labelA);
    from = { a: framesA.frames.length, b: framesB.frames.length };
    await logoutViaSettings(page);
    await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
    const logoutMs = await exitDespawnMs(page, pageB, framesA, framesB, spawn.eid, from);
    const load = probe.stop();
    await attachJson(testInfo, 'exit-despawn', { toSelectMs, logoutMs, load });
    await expectTiming(testInfo, 'D-26 "Về chọn nhân vật" → người khác thấy biến mất', LIMITS.despawn, toSelectMs, {
      load,
    });
    await expectTiming(testInfo, 'D-26 "Đăng xuất" → người khác thấy biến mất', LIMITS.despawn, logoutMs, { load });
  },
);

for (const suffix of repeatSuffixes()) {
  test(`NT1-51 (a): đứng yên ở windy_meadow, đăng xuất, đăng nhập lại → đúng map, lệch ≤ 32 px${suffix}`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(300_000);
    const me = await enterWorld(page, request, { place: { mapId: MAP, x: 2400, y: Y }, namePrefix: 'Sav' });
    await holdKey(page, 'KeyD', 500); // vị trí trong RAM khác dòng DB lúc vào (A-295: lưu từ RAM)
    const before = (await waitStanding(page)).server;
    await logoutViaSettings(page);
    await loginAndPlay(page, me.account);
    const d = await waitForDebug(page, (x) => x.session.enter !== null, 'session.enter sau khi vào lại');
    const enter = d.session.enter;
    if (enter === null) throw new Error('thiếu session.enter');
    const offPx = Math.hypot(enter.spawn.x - before.x, enter.spawn.y - before.y);
    await attachJson(testInfo, 'resume-after-logout', { before, session: d.session, offPx });
    expect(d.session.resumed).toBe(false);
    expect(enter.mapId).toBe(MAP);
    expect(offPx).toBeLessThanOrEqual(RESUME_MAX_PX);
  });
}

test('Đăng xuất lỗi (503): settings-error, đóng cửa sổ → game-error có Thử lại + Về chọn nhân vật; Thử lại nối lại', async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  await enterWorld(page, request, { place: { mapId: MAP, x: 2850, y: Y }, namePrefix: 'Lgf' });
  await page.route('**/api/auth/logout', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } }),
    }),
  );
  await openSettingsWithKey(page);
  const logout = page.getByTestId(TID.settingsLogout);
  await logout.click();
  await expect(page.getByTestId(TID.settingsError)).toBeVisible();
  await expect(page.getByTestId(TID.settingsError)).toContainText(vi.errors.SERVICE_UNAVAILABLE);
  await expect(logout).toBeEnabled(); // nút Đăng xuất là nút thử lại
  // Đăng xuất đóng socket trước khi gọi REST (D-26): thế giới đứng yên phía sau cửa sổ.
  await expect.poll(async () => (await readDebug(page)).connection).toBe('closed');
  // C6.2: đóng cửa sổ (Esc, nền hoặc X) khi socket đã đóng → khung `game-error`. Kiểm Esc trước (soft), rồi nút X.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TID.settingsWindow)).toHaveCount(0);
  await expect.soft(page.getByTestId(TID.gameError), 'Esc sau khi đăng xuất lỗi → game-error').toBeVisible();
  if ((await page.getByTestId(TID.gameError).count()) === 0) {
    await openSettingsWithKey(page);
    await logout.click();
    await expect(page.getByTestId(TID.settingsError)).toBeVisible();
    await page.getByTestId(TID.settingsWindowClose).click();
  }
  await expect(page.getByTestId(TID.gameError)).toBeVisible();
  await expect(page.getByTestId(TID.gameErrorMessage)).toHaveText(vi.game.connectionClosed);
  await expect(page.getByTestId(TID.gameBack)).toBeVisible();
  await page.getByTestId(TID.gameRetry).click();
  await expect(page.getByTestId(TID.gameError)).toHaveCount(0);
  await expect.poll(async () => (await readDebug(page)).connection, { timeout: WAIT.enterMs }).toBe('active');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
