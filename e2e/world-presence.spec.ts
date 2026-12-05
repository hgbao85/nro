// E2E người chơi khác trong AOI (NT1-21 phần người chơi khác, P1-41 pagehide; QA HUD-07): A và B (hai tài khoản, hai
// context) đứng cách nhau 300 px; B thấy đúng 1 điểm người chơi trên mini-map và A trong `__DW_DEBUG__.entities`;
// điểm của A di chuyển khi A giữ D; A đóng trang (pagehide → `client namespace disconnect`) → trong ≤ 2 s B không
// còn A. Cặp nhân vật đặt ở giữa `windy_meadow` (x 1800 / 2100): xa mọi vùng mà spec khác dùng hơn bán kính AOI
// 1000 px, nên "đúng 1" không bị nhân vật của spec chạy song song làm sai (spec khác ở dawn_village hoặc gần hai
// đầu windy_meadow).
import { expect, test } from '@playwright/test';
import { disconnectPlacementClient } from './support/db';
import { enterWorld, readDebug } from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { TID } from './support/test-ids';

const MAP = 'windy_meadow';
const PLACE_A = { mapId: MAP, x: 1800, y: 640 } as const;
const PLACE_B = { mapId: MAP, x: 2100, y: 640 } as const;
const DESPAWN_MAX_MS = 2_000;

test.skip(({ browserName }) => browserName !== 'chromium', 'Spec nặng chỉ chạy trên Chromium (T4)');
test.afterAll(disconnectPlacementClient);

test('B thấy A trên mini-map và trong AOI; A đóng trang → B không còn A trong ≤ 2 s', async ({
  page,
  browser,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(150_000);
  const contextB = await browser.newContext({
    ...(baseURL !== undefined ? { baseURL } : {}),
    locale: 'vi-VN',
    viewport: { width: 1280, height: 720 },
  });
  try {
    const pageB = await contextB.newPage();
    const a = await enterWorld(page, request, { place: PLACE_A, namePrefix: 'PrsA' });
    await enterWorld(pageB, request, { place: PLACE_B, namePrefix: 'PrsB' });

    const dotsB = pageB.getByTestId(TID.hudMinimapPlayer);
    await expect
      .poll(async () => (await readDebug(pageB)).entities.map((e) => e.name), { timeout: 5_000 })
      .toEqual([a.character.name]);
    await expect(dotsB).toHaveCount(1);
    await expect(pageB.getByTestId(TID.hudMinimapSelf)).toHaveCount(1);
    const seen = (await readDebug(pageB)).entities[0];
    const dotX0 = Number(await dotsB.getAttribute('data-world-x'));
    expect(Math.abs(dotX0 - (seen?.serverX ?? Number.NaN))).toBeLessThanOrEqual(2);
    expect(Math.abs(dotX0 - PLACE_A.x)).toBeLessThanOrEqual(2);

    // Điểm của A trên mini-map của B di chuyển theo A (mini-map cập nhật ≤ 4 Hz).
    await page.keyboard.down('KeyD');
    try {
      await expect
        .poll(async () => Number(await dotsB.getAttribute('data-world-x')), { timeout: 5_000 })
        .toBeGreaterThan(dotX0 + 30);
    } finally {
      await page.keyboard.up('KeyD');
    }
    await expect.poll(async () => (await readDebug(page)).entities.length).toBe(1); // A cũng thấy đúng B

    // P1-41: pagehide → client tự đóng socket (D-26) → server gỡ entity ngay (SD-1) → B nhận entity:despawn.
    const probe = startLoadProbe();
    const closedAt = Date.now();
    await page.close({ runBeforeUnload: true });
    await expect
      .poll(async () => (await readDebug(pageB)).entities.length, { timeout: DESPAWN_MAX_MS, intervals: [50] })
      .toBe(0);
    const entityGoneMs = Date.now() - closedAt;
    await expect(dotsB).toHaveCount(0, { timeout: Math.max(1, DESPAWN_MAX_MS - entityGoneMs) });
    const dotGoneMs = Date.now() - closedAt;
    const load = probe.stop();
    await attachJson(testInfo, 'pagehide-despawn', { entityGoneMs, dotGoneMs, limitMs: DESPAWN_MAX_MS, load });
    expect(dotGoneMs, load.note).toBeLessThanOrEqual(DESPAWN_MAX_MS);
  } finally {
    await contextB.close();
  }
});
