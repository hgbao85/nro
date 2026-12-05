// E2E HUD của màn Game (P1-44; NT1-21, NT1-33 phần UI; QA HUD-01..03, 07..09): thanh HP/KI/EXP, cấp, tên map + khu,
// ping, mini-map, cửa sổ Thông tin nhân vật (C) và Bản đồ thế giới (M). Nhân vật đặt ở giữa `dawn_village`
// (x 2200): cách vùng spawn mặc định và vùng portal hơn bán kính AOI 1000 px, để nhân vật của spec khác chạy song
// song không lọt vào mini-map; số điểm người chơi vẫn so với `__DW_DEBUG__.entities` (= người chơi trong AOI).
import { expect, test } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import { disconnectPlacementClient } from './support/db';
import {
  enterWorld,
  instanceNoOf,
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
import { M4_RESERVED_TIDS, TID } from './support/test-ids';

const HUD_PLACE = { mapId: 'dawn_village', x: 2200, y: 512 } as const;
const HUD_LATENCY_MAX_MS = 500; // NT1-33
/** A-188: WebKit sinh texture thủ tục trên luồng chính; quá 60 s thì spec này bỏ WebKit (T4). */
const WEBKIT_ENTER_MAX_MS = 60_000;

test.afterAll(disconnectPlacementClient);

function enterTimeoutFor(browserName: string): number {
  return browserName === 'webkit' ? WEBKIT_ENTER_MAX_MS : 45_000;
}

function statsOfResponse(body: unknown): ReturnType<typeof parsePlayerStats> {
  if (!isRecord(body)) throw new Error('Phản hồi công cụ dev không phải object');
  return parsePlayerStats(body.stats);
}

test.describe('HUD (NT1-33, HUD-01..03)', () => {
  test('HUD và cửa sổ Thông tin khớp player:stats; công cụ dev đổi HP ≤ 500 ms; bảng EXP 99/100/300', async ({
    page,
    request,
    browserName,
  }, testInfo) => {
    test.setTimeout(150_000);
    const frames = recordSocketFrames(page);
    const entry = await enterWorld(page, request, {
      place: HUD_PLACE,
      namePrefix: 'Hud',
      enterTimeoutMs: enterTimeoutFor(browserName),
    });
    await attachJson(testInfo, 'enter-world', { browserName, enterMs: entry.enterMs });

    const s0 = await latestStats(frames);
    await expect(page.getByTestId(TID.hud)).toBeVisible();
    await expect(page.getByTestId(TID.hudName)).toContainText(entry.character.name);
    await expectHudMatchesStats(page, s0);

    await page.keyboard.press('KeyC');
    await expect(page.getByTestId(TID.characterInfoWindow)).toBeVisible();
    const character = { name: entry.character.name, race: asRace(entry.character.race) };
    await expectCharacterInfoMatches(page, s0, character);
    expect(s0.gold).toBe('0'); // GĐ1 chưa có nguồn vàng (D-34)
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(TID.characterInfoWindow)).toHaveCount(0);

    // HUD-02: ba lần đổi HP bằng công cụ dev, đo trong trang từ lúc gọi fetch tới lúc `hud-hp-bar[data-value]` đổi.
    const probe = startLoadProbe();
    const samples: { hp: number; domLatencyMs: number; responseMs: number }[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const hp = s0.hpMax - i;
      const result = await setStatsInPage(
        page,
        entry.character.id,
        { hp },
        {
          token: entry.token,
          watch: { testId: TID.hudHpBar, attribute: 'data-value', expected: String(hp) },
        },
      );
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(statsOfResponse(result.body).hp).toBe(hp);
      expect(result.domLatencyMs, `HUD không đổi sau khi đặt hp=${hp}`).not.toBeNull();
      samples.push({ hp, domLatencyMs: result.domLatencyMs ?? Number.NaN, responseMs: result.responseMs });
    }
    const load = probe.stop();
    const latency = median(samples.map((s) => s.domLatencyMs));
    await attachJson(testInfo, 'hud-latency', { browserName, samples, medianMs: latency, load });
    // Soft: ngưỡng thời gian vẫn làm test đỏ, nhưng phần kiểm chức năng (bảng EXP) bên dưới vẫn chạy và báo kết quả.
    expect.soft(latency, `trung vị độ trễ HUD (${load.note})`).toBeLessThanOrEqual(HUD_LATENCY_MAX_MS);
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
  });
});

test.describe('Mini-map, cửa sổ, tên map, ping (NT1-21, HUD-07..09)', () => {
  test('mini-map 1 điểm mình / 1 mỗi người trong AOI / 1 mỗi portal; C, M, Esc; khu và ping', async ({
    page,
    request,
    browserName,
  }, testInfo) => {
    test.setTimeout(120_000);
    const entry = await enterWorld(page, request, {
      place: HUD_PLACE,
      namePrefix: 'Map',
      enterTimeoutMs: enterTimeoutFor(browserName),
    });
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
        .poll(async () => Number(await self.getAttribute('data-world-x')), { timeout: 5_000 })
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
    await expect.poll(async () => (await readDebug(page)).pingMs, { timeout: 10_000 }).not.toBeNull();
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

    // D-07: phần tử của M4 chưa được render; nút "Đổi nhân vật" tạm của M2 đã bỏ.
    for (const id of [...M4_RESERVED_TIDS, 'game-character']) await expect(page.getByTestId(id)).toHaveCount(0);
  });
});
