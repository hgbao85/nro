// E2E HUD của màn Game (P1-44; NT1-21, NT1-33 phần UI; QA HUD-01..03, 07..09): thanh HP/KI/EXP, cấp, tên map + khu,
// ping, mini-map, cửa sổ Thông tin nhân vật (C) và Bản đồ thế giới (M). Nhân vật đặt ở giữa `dawn_village`
// (x 2200): cách vùng spawn mặc định và vùng portal hơn bán kính AOI 1000 px, để nhân vật của spec khác chạy song
// song không lọt vào mini-map; số điểm người chơi vẫn so với `__DW_DEBUG__.entities` (= người chơi trong AOI).
// Chạy trên cả ba trình duyệt. Độ trễ HUD đo trong trang (support/dev-stats.ts); gate chỉ giữ giới hạn chống treo,
// ngưỡng ≤ 500 ms của NT1-33 kiểm ở `pnpm test:perf` (tag `@sla`, support/sla.ts).
import { vi } from '../apps/client/src/i18n/vi';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  instanceNoOf,
  labelOf,
  readDebug,
  recordSocketFrames,
  setStatsInPage,
  type DwDebugSnapshot,
} from './support/game';
import {
  asRace,
  expectCharacterInfoMatches,
  expectHudMatchesStats,
  latestStats,
  parsePlayerStats,
} from './support/hud';
import { isRecord } from './support/json';
import { attachJson, median, startLoadProbe } from './support/machine-load';
import { expectTiming, LIMITS, SLA_TAG, WAIT } from './support/sla';
import { TID } from './support/test-ids';

const HUD_PLACE = { mapId: 'dawn_village', x: 2200, y: 512 } as const;

test.afterAll(disconnectPlacementClient);

function statsOfResponse(body: unknown): ReturnType<typeof parsePlayerStats> {
  if (!isRecord(body)) throw new Error('Phản hồi công cụ dev không phải object');
  return parsePlayerStats(body.stats);
}

test.describe('HUD (NT1-33, HUD-01..03)', () => {
  test(
    'HUD và cửa sổ Thông tin khớp player:stats; công cụ dev đổi HP (≤ 500 ms ở perf); bảng EXP 99/100/300',
    { tag: SLA_TAG },
    async ({ page, request, browserName }, testInfo) => {
      test.setTimeout(240_000);
      const frames = recordSocketFrames(page);
      const entry = await enterWorld(page, request, { place: HUD_PLACE, namePrefix: 'Hud' });
      await attachJson(testInfo, 'enter-world', { browserName, enterMs: entry.enterMs });

      const s0 = await latestStats(frames);
      await expect(page.getByTestId(TID.hud)).toBeVisible();
      await expect(page.getByTestId(TID.hudName)).toContainText(labelOf(entry));
      await expectHudMatchesStats(page, s0);

      await page.keyboard.press('KeyC');
      await expect(page.getByTestId(TID.characterInfoWindow)).toBeVisible();
      const character = { name: labelOf(entry), race: asRace(entry.character.race) };
      await expectCharacterInfoMatches(page, s0, character);
      expect(s0.gold).toBe('0'); // GĐ1 chưa có nguồn vàng (D-34)
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(TID.characterInfoWindow)).toHaveCount(0);

      // HUD-02: ba lần đổi HP bằng công cụ dev, đo trong trang từ lúc gọi fetch tới lúc `hud-hp-bar[data-value]` đổi.
      const probe = startLoadProbe();
      const samples: { hp: number; domLatencyMs: number; responseMs: number; networkRetries: number }[] = [];
      for (let i = 1; i <= 3; i += 1) {
        const hp = s0.hpMax - i;
        const result = await setStatsInPage(
          page,
          entry.character.id,
          { hp },
          {
            token: entry.token,
            watch: { testId: TID.hudHpBar, attribute: 'data-value', expected: String(hp) },
            timeoutMs: LIMITS.hud.antiHangMs,
          },
        );
        expect(result.status, JSON.stringify(result.body)).toBe(200);
        expect(statsOfResponse(result.body).hp).toBe(hp);
        expect(
          result.domLatencyMs,
          `HUD không đổi trong ${LIMITS.hud.antiHangMs} ms sau khi đặt hp=${hp}`,
        ).not.toBeNull();
        samples.push({
          hp,
          domLatencyMs: result.domLatencyMs ?? Number.NaN,
          responseMs: result.responseMs,
          networkRetries: result.networkRetries,
        });
      }
      const load = probe.stop();
      const latency = median(samples.map((s) => s.domLatencyMs));
      await attachJson(testInfo, 'hud-latency', { browserName, samples, medianMs: latency, load });
      await expectTiming(testInfo, 'NT1-33 HUD đổi sau công cụ dev (trung vị 3 lần)', LIMITS.hud, latency, {
        load,
        samples: samples.map((x) => Math.round(x.domLatencyMs)),
      });
      await expectHudMatchesStats(page, await latestStats(frames));

      // HUD-03, D-37: expThreshold(n) = 50·n·(n − 1) → exp 99 = cấp 1, 100 = cấp 2, 300 = cấp 3.
      const table = [
        { exp: '99', level: 1, expToNext: '100' },
        { exp: '100', level: 2, expToNext: '300' },
        { exp: '300', level: 3, expToNext: '600' },
      ];
      for (const row of table) {
        const before = frames.received('player:stats').length;
        const result = await setStatsInPage(
          page,
          entry.character.id,
          { exp: row.exp },
          {
            token: entry.token,
            watch: { testId: TID.hudExpBar, attribute: 'data-value', expected: row.exp },
            timeoutMs: LIMITS.hud.antiHangMs,
          },
        );
        expect(result.status, JSON.stringify(result.body)).toBe(200);
        const stats = statsOfResponse(result.body);
        expect({ level: stats.level, expToNext: stats.expToNext }).toEqual({
          level: row.level,
          expToNext: row.expToNext,
        });
        const pushed = await latestStats(frames, before + 1);
        expect(pushed).toEqual(stats); // HUD đọc đúng gói player:stats server đẩy (≤ 1 tick sau khi RAM đổi)
        await expectHudMatchesStats(page, pushed);
        await expect(page.getByTestId(TID.hudLevel)).toHaveText(vi.hud.level.replace('{level}', String(row.level)));
      }
    },
  );
});

test.describe('Mini-map, cửa sổ, tên map, ping (NT1-21, HUD-07..09)', () => {
  test('mini-map 1 điểm mình / 1 mỗi người trong AOI / 1 mỗi portal; C, M, Esc; khu và ping', async ({
    page,
    request,
    browserName,
  }, testInfo) => {
    test.setTimeout(240_000);
    const entry = await enterWorld(page, request, { place: HUD_PLACE, namePrefix: 'Map' });
    await attachJson(testInfo, 'enter-world', { browserName, enterMs: entry.enterMs });
    const first = await readDebug(page);
    const instanceId = first.map?.instanceId ?? '';
    expect(first.map?.mapId).toBe('dawn_village');

    // HUD-09: tên map theo vi.maps (A-221) và số khu.
    const mapName = page.getByTestId(TID.hudMapName);
    await expect(mapName).toHaveAttribute('data-map-id', 'dawn_village');
    await expect(mapName).toHaveText(vi.maps.dawn_village);
    const instanceNo = String(instanceNoOf(instanceId));
    await expect(page.getByTestId(TID.hudInstance)).toHaveAttribute('data-value', instanceNo);
    await expect(page.getByTestId(TID.hudInstance)).toHaveText(vi.hud.instance.replace('{n}', instanceNo));

    // NT1-21: đúng 1 điểm cho mình, 1 cho mỗi portal (dawn_village có 1), 1 cho mỗi người chơi trong AOI.
    const minimap = page.getByTestId(TID.hudMinimap);
    await expect(minimap).toHaveAttribute('data-map-width', String(first.camera.mapW));
    await expect(minimap).toHaveAttribute('data-map-height', String(first.camera.mapH));
    await expect(minimap.getByTestId(TID.hudMinimapSelf)).toHaveCount(1);
    await expect(minimap.getByTestId(TID.hudMinimapPortal)).toHaveCount(1);
    const playerDots = minimap.getByTestId(TID.hudMinimapPlayer);
    await expect
      .poll(
        async () => {
          const [dots, frame] = await Promise.all([playerDots.count(), readDebug(page)]);
          return dots === frame.entities.length;
        },
        { message: 'số hud-minimap-player phải bằng số người chơi trong AOI (__DW_DEBUG__.entities)' },
      )
      .toBe(true);
    const others = (await readDebug(page)).entities.length;
    await attachJson(testInfo, 'minimap', { playersInAoi: others, note: 'Spec chạy riêng thì bằng 0' });

    const self = minimap.getByTestId(TID.hudMinimapSelf);
    const x0 = Number(await self.getAttribute('data-world-x'));
    expect(Math.abs(x0 - HUD_PLACE.x)).toBeLessThanOrEqual(2);
    await page.keyboard.down('KeyD');
    try {
      await expect
        .poll(async () => Number(await self.getAttribute('data-world-x')), { timeout: WAIT.stateMs })
        .toBeGreaterThan(x0 + 30);
    } finally {
      await page.keyboard.up('KeyD');
    }

    // HUD-08 (phần M3): C/M bật tắt cửa sổ, Esc đóng; Bản đồ thế giới có 2 map và vị trí hiện tại.
    const info = page.getByTestId(TID.characterInfoWindow);
    const worldMap = page.getByTestId(TID.worldMapWindow);
    await page.keyboard.press('KeyM');
    await expect(worldMap).toBeVisible();
    await expect(worldMap.getByTestId(TID.worldMapNode)).toHaveCount(2);
    const current = worldMap.getByTestId(TID.worldMapNode).filter({ has: page.getByTestId(TID.worldMapCurrent) });
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-map-id', 'dawn_village');
    await expect(current).toHaveAttribute('aria-current', 'location');
    await page.keyboard.press('Escape');
    await expect(worldMap).toHaveCount(0);
    await page.keyboard.press('KeyC');
    await expect(info).toBeVisible();
    await page.keyboard.press('KeyC');
    await expect(info).toHaveCount(0);
    await page.getByTestId(TID.hudBtnWorldMap).click();
    await expect(worldMap).toBeVisible();
    await page.getByTestId(TID.worldMapWindowClose).click();
    await expect(worldMap).toHaveCount(0);
    await page.getByTestId(TID.hudBtnCharacter).click();
    await expect(info).toBeVisible();
    await page.getByTestId(TID.characterInfoWindowClose).click();
    await expect(info).toHaveCount(0);

    // HUD-09: `hud-ping` = __DW_DEBUG__.pingMs sau time:pong đầu tiên (A-229).
    await expect.poll(async () => (await readDebug(page)).pingMs, { timeout: WAIT.stateMs }).not.toBeNull();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.querySelector('[data-testid="hud-ping"]');
          const ping = (window as Window & { __DW_DEBUG__?: DwDebugSnapshot | null }).__DW_DEBUG__?.pingMs ?? null;
          return (
            ping !== null && el?.getAttribute('data-value') === String(ping) && el.textContent?.trim() === `${ping} ms`
          );
        }),
      )
      .toBe(true);

    // D-07: lớp phủ mất kết nối, nút Thử lại của nó và hộp thoại bị ngắt chỉ có khi có sự cố; nút "Đổi nhân vật" tạm
    // của M2 đã bỏ. Nút Cài đặt (O) có trong hàng nút HUD; khung chat có mặt và thu gọn mỗi lần vào màn Game (A-307).
    for (const id of [TID.reconnectOverlay, TID.reconnectRetry, TID.kickedDialog, 'game-character']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await expect(page.getByTestId(TID.hudBtnSettings)).toBeVisible();
    await expect(page.getByTestId(TID.hudBtnSettings)).toHaveText(vi.hud.settingsButton);
    await expect(page.getByTestId(TID.chat)).toBeVisible();
    await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');
    await expect(page.getByTestId(TID.chatToggle)).toHaveAttribute('aria-expanded', 'false');
  });
});
