// E2E người chơi khác trong AOI (NT1-21 phần người chơi khác, NT1-30 "đóng tab ≤ 1 s", P1-41 pagehide; QA HUD-07), chạy
// trên cả ba trình duyệt: A và B (hai tài khoản, hai context) đứng cách nhau 300 px; B thấy A trong
// `__DW_DEBUG__.entities` và đúng một điểm mini-map ở vị trí của A; điểm đó di chuyển khi A giữ D; A đóng trang → trang
// gửi gói `41/game` (`pagehide` → `client namespace disconnect`, D-26; đóng tab thật trên cả ba trình duyệt, chờ trang
// đóng xong rồi mới chờ despawn, support/close-tab.ts, A-350) → B nhận `entity:despawn` của A, không qua LINKDEAD. Độ
// trễ đo bằng đồng hồ của hai trang (mốc Date.now() trang A ghi lúc gửi `41/game`, A-344; mốc Date.now() trang B ghi
// lúc nhận despawn, support/page-socket-log.ts); ≤ 1 s chỉ kiểm ở `pnpm test:perf` (tag `@sla`, QA-P1-12). Cặp nhân vật
// ở giữa `windy_meadow` (x 1800 / 2100). Mọi phép kiểm lọc theo nhãn tên và eid của chính spec (A-347): spec khác chạy
// song song có thể có người chơi trong cùng vùng.
import type { Page } from '@playwright/test';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import { CLOSE_DESPAWN_MS, closeTab, expectCloseTabDespawn, readCloseTab, watchCloseTab } from './support/close-tab';
import {
  enterWorld,
  entityByName,
  installDisconnectMark,
  installPageSocketOrder,
  labelOf,
  readDebug,
  recordSocketFrames,
  type DwDebugSnapshot,
} from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { openSameOrigin, waitDespawnOf, waitForPartner, waitSpawnOf } from './support/two-players';
import { openApp } from './support/ui';

const MAP = 'windy_meadow';
const PLACE_A = { mapId: MAP, x: 1800, y: 640 } as const;
const PLACE_B = { mapId: MAP, x: 2100, y: 640 } as const;
/** Điểm mini-map làm tròn tới px; vị trí vẽ đã nội suy của người đứng yên bằng mẫu server. */
const DOT_MATCH_PX = 2;

test.afterAll(disconnectPlacementClient);

/** Số điểm `hud-minimap-player` nằm trong `DOT_MATCH_PX` quanh x đã cho (lọc điểm của người chơi spec khác). */
async function dotsNear(page: Page, x: number): Promise<number[]> {
  const xs = await page
    .getByTestId(TID.hudMinimapPlayer)
    .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-world-x'))));
  return xs.filter((v) => Math.abs(v - x) <= DOT_MATCH_PX);
}

test(
  'B thấy A trên mini-map và trong AOI; A đóng trang (41/game) → B nhận despawn của A (≤ 1 s ở perf)',
  { tag: SLA_TAG },
  async ({ page, context, browser, request, baseURL, browserName }, testInfo) => {
    test.setTimeout(300_000);
    await installDisconnectMark(page);
    const contextB = await openSameOrigin(browser, baseURL);
    const pageB = await contextB.newPage();
    await installPageSocketOrder(pageB);
    const framesB = recordSocketFrames(pageB);
    const a = await enterWorld(page, request, { place: PLACE_A, namePrefix: 'PrsA' });
    const b = await enterWorld(pageB, request, { place: PLACE_B, namePrefix: 'PrsB' });
    const labelA = labelOf(a);

    const seen = await waitForPartner(pageB, labelA);
    const spawnA = await waitSpawnOf(framesB, labelA);
    expect(spawnA.eid).toBe(seen.eid);
    await waitForPartner(page, labelOf(b)); // A cũng thấy B
    expect(Math.abs(seen.serverX - PLACE_A.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(seen.x - seen.serverX)).toBeLessThanOrEqual(1); // đứng yên: vị trí vẽ = mẫu server
    await expect.poll(async () => (await dotsNear(pageB, seen.serverX)).length, { timeout: WAIT.stateMs }).toBe(1);
    await expect(pageB.getByTestId(TID.hudMinimapSelf)).toHaveCount(1);

    // Điểm của A trên mini-map của B di chuyển theo A (mini-map cập nhật ≤ 4 Hz, vị trí đã nội suy).
    const xOfA = async (): Promise<number> => entityByName(await readDebug(pageB), labelA)?.x ?? Number.NaN;
    await page.keyboard.down('KeyD');
    try {
      await expect.poll(xOfA, { timeout: WAIT.stateMs }).toBeGreaterThan(seen.x + 30);
    } finally {
      await page.keyboard.up('KeyD');
    }
    await expect
      .poll(
        async () => {
          const frame: DwDebugSnapshot = await readDebug(pageB);
          const now = entityByName(frame, labelA);
          return now === undefined ? 0 : (await dotsNear(pageB, now.x)).length;
        },
        { timeout: WAIT.stateMs, message: 'một điểm mini-map ở vị trí đã nội suy của A' },
      )
      .toBe(1);

    // P1-41: pagehide → client tự đóng socket (gói 41/game) → server gỡ entity ngay (D-26) → B nhận entity:despawn.
    const lastX = await xOfA();
    const linkdead = await watchCloseTab(page, pageB, labelA);
    const probe = startLoadProbe();
    const fromIndex = framesB.frames.length;
    await closeTab(page, browserName);
    await waitDespawnOf(framesB, spawnA.eid, { fromIndex, timeoutMs: CLOSE_DESPAWN_MS });
    const reader = await context.newPage();
    await openApp(reader);
    const closed = await readCloseTab(reader, pageB, spawnA.eid, linkdead);
    await expect
      .poll(async () => entityByName(await readDebug(pageB), labelA) === undefined, { timeout: WAIT.stateMs })
      .toBe(true);
    if (Number.isFinite(lastX)) await expect.poll(async () => (await dotsNear(pageB, lastX)).length).toBe(0);
    const load = probe.stop();
    const despawnMs = await expectCloseTabDespawn(
      testInfo,
      'NT1-30 đóng tab → người khác thấy biến mất',
      closed,
      load,
      browserName,
    );
    await attachJson(testInfo, 'pagehide-despawn', { despawnMs, eid: spawnA.eid, closed, load });
  },
);
