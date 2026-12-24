// E2E hợp đồng debug và `data-testid` của D-18 (P1-50; NT1-40; ARCHITECTURE.md mục 16.3), cả ba trình duyệt:
// - Bản dev có `window.__DW_DEBUG__` đủ trường D-18 với đúng kiểu (support/debug-contract.ts) và chỉ đọc: getter không có
//   setter, gán không đổi được, khung trả về đã đóng băng sâu; A thấy B trong `entities` với đủ trường.
// - Đi qua mọi màn và trạng thái có phần tử của D-18 (đăng nhập kèm khung bảo trì giả lập, đăng ký, quên mật khẩu, chọn
//   nhân vật và hộp thoại xoá, tạo nhân vật, màn Game PC và khung chat, chế độ cảm ứng, màn dọc, mất kết nối): mỗi id của
//   `D18_TEST_IDS` hiện ra ít nhất một lần.
// Nửa còn lại của NT1-40 (bản `pnpm build` không có biến debug) là `pnpm scan:bundle` (tools/bundle-scan).
import type { Page } from '@playwright/test';
import { createCharacterViaApi, registerViaApi } from './support/api';
import { waitReconnected } from './support/busy';
import { d18Problems } from './support/debug-contract';
import { expect, test } from './support/fixtures';
import { labelOf, playFromCharacterSelect, readDebug, waitForDebug, type DwDebugSnapshot } from './support/game';
import { attachJson } from './support/machine-load';
import { assertFlatGround } from './support/map-ground';
import { waitConnectionSettled } from './support/reconnect-support';
import { closeSettings, openSettingsWithKey } from './support/settings';
import { WAIT } from './support/sla';
import { D18_TEST_IDS, TID, raceButton } from './support/test-ids';
import { enterPair, openSecondOrigin } from './support/two-players';
import { expectCharacterList, gotoLogin, loginViaUi } from './support/ui';
import { characterName, newAccount } from './support/unique';
import { installWsControl } from './support/ws-control';

const MAP = 'dawn_village';
const GROUND_Y = 512;
const PLACE_A = { mapId: MAP, x: 1700, y: GROUND_Y } as const;
const PLACE_B = { mapId: MAP, x: 1900, y: GROUND_Y } as const;
const PORTRAIT = { width: 375, height: 812 };
/** A-188: WebKit sinh texture thủ tục trên luồng chính, vào thế giới chậm hơn. */
const ENTER_MS: Readonly<Record<string, number>> = { chromium: WAIT.enterMs, firefox: WAIT.enterMs, webkit: 180_000 };

/** Trích phần D-18 của khung debug để đính vào báo cáo (khung đầy đủ rất dài). */
function d18Excerpt(frame: DwDebugSnapshot, partnerLabel: string): Record<string, unknown> {
  const self = frame.self;
  return {
    map: frame.map,
    tick: frame.tick,
    self:
      self === null
        ? null
        : {
            eid: self.eid,
            predicted: self.predicted,
            server: self.server,
            ackSeq: self.ackSeq,
            pendingInputs: self.pendingInputs,
            corrections: self.corrections,
          },
    entities: frame.entities.filter((e) => e.name === partnerLabel),
    fps: frame.fps,
    pingMs: frame.pingMs,
    connection: frame.connection,
  };
}

test('NT1-40: bản dev có window.__DW_DEBUG__ đủ trường D-18 (map, tick, self, entities, fps, pingMs, connection), chỉ đọc', async ({
  page,
  request,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(420_000);
  assertFlatGround(MAP, PLACE_A.x - 50, PLACE_B.x + 50, GROUND_Y);
  const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
  const { b } = await enterPair(page, pageB, request, {
    a: { place: PLACE_A, namePrefix: 'DbA' },
    b: { place: PLACE_B, namePrefix: 'DbB' },
  });
  const partner = labelOf(b);
  // pingMs = null trước time:pong đầu tiên (A-229): chờ có số rồi mới kiểm cả khung. Máy bận có thể vừa nối lại thoáng
  // qua (QA-P1-12): chờ socket `active` để trạng thái kết nối không làm hỏng phép kiểm kiểu.
  const frame = await waitForDebug(
    page,
    (d) => d.connection === 'active' && typeof d.pingMs === 'number' && d.entities.some((e) => e.name === partner),
    'socket active, pingMs là số và còn thấy B',
  );
  const problems = d18Problems(frame, partner);
  await attachJson(testInfo, 'dw-debug-d18', { problems, keys: Object.keys(frame), d18: d18Excerpt(frame, partner) });
  expect(problems).toEqual([]);

  // Ngoài D-18, chỉ để báo cáo: bộ đếm của đồng hồ vẽ và độ trễ theo đích (D-54, ARCHITECTURE.md mục 16.3) có mặt, đúng
  // kiểu; đã có snapshot nên đồng hồ vẽ đã neo ít nhất một lần.
  const renderClock = frame.interp.renderClock;
  const targetDelay = frame.smoothness.extras.targetDelay;
  await attachJson(testInfo, 'dw-debug-render-clock', { renderClock, targetDelay });
  expect(Object.values(renderClock).every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)).toBe(true);
  expect(renderClock.anchors).toBeGreaterThanOrEqual(1);
  expect(typeof targetDelay.outside70_130).toBe('number');

  // Chỉ đọc: thuộc tính là getter không có setter; Reflect.set trả false và không thay được khung; khung đã đóng băng sâu.
  const access = await page.evaluate(() => {
    const key = '__DW_DEBUG__';
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
    const desc = Object.getOwnPropertyDescriptor(window, key);
    const assigned = Reflect.set(window, key, { tick: -1 });
    const after: unknown = Reflect.get(window, key);
    const self = isObject(after) ? after['self'] : null;
    return {
      getter: typeof desc?.get === 'function',
      setter: desc?.set !== undefined,
      dataProperty: desc !== undefined && 'value' in desc,
      assigned,
      replaced: !isObject(after) || after['tick'] === -1,
      frozen: isObject(after) && Object.isFrozen(after),
      selfFrozen: isObject(self) && Object.isFrozen(self),
      mutateTick: isObject(after) ? Reflect.set(after, 'tick', -1) : null,
    };
  });
  await attachJson(testInfo, 'dw-debug-read-only', access);
  expect(access).toEqual({
    getter: true,
    setter: false,
    dataProperty: false,
    assigned: false,
    replaced: false,
    frozen: true,
    selfFrozen: true,
    mutateTick: false,
  });
});

/** Chọn chế độ điều khiển trong cửa sổ Cài đặt (phím O), rồi đóng cửa sổ. */
async function setControlMode(page: Page, testId: string): Promise<void> {
  await openSettingsWithKey(page);
  await page.getByTestId(testId).check();
  await closeSettings(page);
}

/** Mọi `data-testid` đang có trong DOM (kiểm kê cho báo cáo). */
function testIdsInDom(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[data-testid]'), (el) => el.getAttribute('data-testid') ?? '');
    return Array.from(new Set(ids)).sort();
  });
}

test('NT1-40: đủ data-testid của D-18 qua các màn (đăng nhập, đăng ký, quên mật khẩu, nhân vật, Game PC/cảm ứng, màn dọc, mất kết nối)', async ({
  page,
  request,
  browserName,
}, testInfo) => {
  test.setTimeout(600_000);
  const seen = new Map<string, string>(); // id → bước đầu tiên thấy id đó hiện ra
  const inventory: Record<string, string[]> = {};
  const step = async (label: string, ids: readonly string[]): Promise<void> => {
    for (const id of ids) {
      await expect(page.getByTestId(id).first(), `${label}: ${id}`).toBeVisible();
      if (!seen.has(id)) seen.set(id, label);
    }
    inventory[label] = await testIdsInDom(page);
  };
  const ws = await installWsControl(page); // cài trước lần goto đầu tiên; mặc định passthrough

  // Đăng nhập, khung bảo trì: giả lập phản hồi status (server e2e không bật MAINTENANCE_MODE, D-31).
  await page.route('**/api/public/status', async (route) => {
    const response = await route.fetch();
    const body: unknown = await response.json();
    const base = typeof body === 'object' && body !== null ? body : {};
    const maintenance = { active: true, message: 'Kiểm thử E2E D-18', startsAt: null, endsAt: null };
    await route.fulfill({ response, json: { ...base, maintenance } });
  });
  await gotoLogin(page);
  await step('login', [TID.loginUsername, TID.loginPassword, TID.loginRemember, TID.loginSubmit, TID.systemNotice]);
  await page.unroute('**/api/public/status');
  await page.getByTestId(TID.loginToRegister).click();
  await step('register', [TID.registerSubmit]);
  await page.getByTestId(TID.registerToLogin).click();
  await page.getByTestId(TID.loginToForgot).click();
  await step('forgot', [TID.forgotEmail]);

  // Chọn nhân vật, hộp thoại xoá (huỷ), tạo nhân vật (huỷ).
  const account = newAccount();
  const token = await registerViaApi(request, account);
  await createCharacterViaApi(request, token, characterName('Tid'));
  await gotoLogin(page);
  await loginViaUi(page, account);
  await expectCharacterList(page, 1);
  await step('character-select', [TID.charListItem, TID.charPlay]);
  await page.getByTestId(TID.charListItem).first().getByTestId(TID.charDelete).click();
  await expect(page.getByTestId(TID.charDeleteDialog)).toBeVisible();
  await step('character-delete-dialog', [TID.charDeleteConfirm]);
  await page.getByTestId(TID.charDeleteCancel).click();
  await expect(page.getByTestId(TID.charDeleteDialog)).toHaveCount(0);
  await page.getByTestId(TID.charCreateOpen).click();
  await step('character-create', [TID.charCreateName, raceButton('human')]);
  await page.getByTestId(TID.charCreateCancel).click();
  await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();

  // Màn Game, chế độ PC: HUD; khung chat mở rộng (gửi một tin để khung log có dòng).
  await playFromCharacterSelect(page, ENTER_MS[browserName] ?? WAIT.enterMs);
  await expect(page.getByTestId(TID.hud)).toBeVisible();
  await step('game-pc', [TID.hudHpBar, TID.hudKiBar, TID.hudExpBar, TID.hudPing]);
  await page.getByTestId(TID.chatToggle).click();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'true');
  const text = `d18 ${Date.now() % 100_000}`;
  await page.getByTestId(TID.chatInput).fill(text);
  await page.getByTestId(TID.chatSend).click();
  await expect(page.getByTestId(TID.chatLineText).filter({ hasText: text })).toHaveCount(1);
  await step('game-chat', [TID.chatInput, TID.chatSend, TID.chatLog]);
  await page.getByTestId(TID.chatToggle).click();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');

  // Chế độ cảm ứng (chọn trong Cài đặt): joystick, nút nhảy; màn dọc → lớp phủ xoay thiết bị (A-228).
  const viewport = page.viewportSize();
  await setControlMode(page, TID.settingsControlModeMobile);
  await step('game-touch', [TID.joystick, TID.btnJump]);
  await page.setViewportSize(PORTRAIT);
  await step('game-touch-portrait', [TID.rotateDeviceOverlay]);
  if (viewport !== null) await page.setViewportSize(viewport);
  await expect(page.getByTestId(TID.rotateDeviceOverlay)).toHaveCount(0);
  await setControlMode(page, TID.settingsControlModePc);

  // Mất kết nối: giữ lần nối lại, cắt transport → lớp phủ `reconnecting`; nhả → nối lại xong.
  await waitConnectionSettled(page, TID.reconnectOverlay, WAIT.stateMs);
  const welcomes = (await readDebug(page)).session.welcomes;
  ws.hold();
  await ws.cut();
  await expect(page.getByTestId(TID.reconnectOverlay)).toHaveAttribute('data-state', 'reconnecting', {
    timeout: WAIT.stateMs,
  });
  await step('reconnect', [TID.reconnectOverlay]);
  ws.release();
  await waitReconnected(page, welcomes, WAIT.enterMs);

  const missing = D18_TEST_IDS.filter((id) => !seen.has(id));
  await attachJson(testInfo, 'd18-testids', { browserName, seen: Object.fromEntries(seen), missing, inventory });
  expect(missing).toEqual([]);
});
