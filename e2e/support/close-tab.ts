// Đóng tab (P1-41, NT1-30, NT1-51 (b); D-26, A-344): kiểm hành vi rồi đo.
// - Hành vi (gate và perf): B nhận `entity:despawn` của A và chưa từng thấy cờ LINKDEAD của A, tức server đã nhận gói
//   `41/game` của trang đang đóng và gỡ A ngay; nếu socket chỉ bị cắt, A sẽ ở LINKDEAD 10 s rồi mới biến mất. Ngoại lệ
//   Firefox, WebKit của Playwright (A-350): dỡ trang có lúc làm mất gói đó, chỉ đòi B nhận despawn (đường dự phòng).
// - Số đo: từ mốc Date.now() mà trang A ghi vào localStorage lúc giao gói `41/game` (A-344) tới Date.now() của trang B
//   lúc nhận despawn. Nếu lần ghi localStorage của trang đang đóng bị mất thì không có số đo (chú thích
//   `measure-missing`), gate vẫn kiểm hành vi ở trên, còn `pnpm test:perf` (Chromium) báo thiếu số đo (QA-P1-12, A-349).
import { expect, type Page, type TestInfo } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import type { MachineLoad } from './machine-load';
import { readDisconnectMark, readPageSocketOrder } from './page-socket-log';
import { waitConnectionSettled, watchEntityFlag } from './reconnect-support';
import { sharedGame } from './shared';
import { expectTiming, isPerfRun, LIMITS, recordPerf, WAIT } from './sla';
import { despawnEids } from './socket-frames';
import { TID } from './test-ids';

const LINKDEAD = sharedGame.EntityFlags.LINKDEAD;

/**
 * Hạn chờ trang đóng thật sau khi yêu cầu đóng (giới hạn chống treo): Firefox bị bỏ đói CPU đã mất 48,6 s mới chạy
 * `beforeunload`/`pagehide` và đóng trang (A-350).
 */
const CLOSE_TAB_MS = 120_000;
/** Chống treo cho despawn sau khi đóng tab, đủ cả đường dự phòng của WebKit (heartbeat ≤ 30 s + grace 10 s, A-350). */
export const CLOSE_DESPAWN_MS = 120_000;

/**
 * Đóng tab A bằng đường đóng trang của chính trình duyệt (trình duyệt tự phát `pagehide`, handler `pagehide` của client
 * gửi `41/game`, D-26), không phát sự kiện giả. Chromium, Firefox: `page.close({ runBeforeUnload: true })` như người
 * dùng đóng tab (`beforeunload` → `pagehide` → `unload`); ở chế độ này Playwright KHÔNG chờ trang đóng xong, nên chờ sự
 * kiện `close` của trang rồi mới chờ người khác nhận despawn: hạn chờ despawn tính từ lúc trang đóng thật (QA-P1-12).
 * WebKit của Playwright trên Windows: chế độ `runBeforeUnload` không bao giờ đóng trang game (đã chờ 120 s, 4/4 lần),
 * nên dùng `page.close()` (dỡ trang, vẫn phát `pagehide` → `unload`, bỏ bước `beforeunload` mà client không dùng, A-350).
 */
export async function closeTab(page: Page, browserName: string): Promise<void> {
  const closed = page.waitForEvent('close', { timeout: CLOSE_TAB_MS });
  await page.close(browserName === 'webkit' ? {} : { runBeforeUnload: true });
  await closed;
}

/**
 * Điều kiện trước rồi bộ ghi cờ LINKDEAD của A trong trang B, gọi ngay trước `closeTab`: kết nối của A đã ổn (socket
 * `active`, lớp phủ mất kết nối đã ẩn) và B đang thấy A không mang LINKDEAD. Máy bận có thể vừa có một lần nối lại
 * thoáng qua của A; LINKDEAD của lần đó không thuộc kịch bản đóng tab (QA-P1-12).
 */
export async function watchCloseTab(pageA: Page, pageB: Page, labelA: string): Promise<{ seen(): Promise<boolean> }> {
  await waitConnectionSettled(pageA, TID.reconnectOverlay, WAIT.stateMs);
  await pageB.waitForFunction(
    ({ name, bit }) => {
      const e = (window as Window & { __DW_DEBUG__?: DwDebugSnapshot | null }).__DW_DEBUG__?.entities.find(
        (x) => x.name === name,
      );
      return e !== undefined && (e.flags & bit) === 0;
    },
    { name: labelA, bit: LINKDEAD },
    { polling: 'raf', timeout: WAIT.stateMs },
  );
  return watchEntityFlag(pageB, labelA, LINKDEAD);
}

export interface CloseTabObservation {
  /** Date.now() của trang A lúc giao gói `41/game` (localStorage); `null` nếu lần ghi bị mất. */
  byeAt: number | null;
  /** Date.now() của trang B lúc nhận `entity:despawn` của A; `null` nếu log của B không có. */
  despawnAt: number | null;
  /** B có lúc nào thấy cờ LINKDEAD của A (bộ ghi trong trang B, cài trước khi đóng tab). */
  linkdeadSeen: boolean;
}

/**
 * Đọc mốc của hai trang sau khi A đóng tab và B đã nhận despawn: `reader` là trang mới cùng origin với A (đọc
 * localStorage), `linkdead` là bộ ghi cờ LINKDEAD của A cài trong trang B trước khi đóng tab.
 */
export async function readCloseTab(
  reader: Page,
  pageB: Page,
  eid: number,
  linkdead: { seen(): Promise<boolean> },
): Promise<CloseTabObservation> {
  const despawn = (await readPageSocketOrder(pageB, 'wall')).find(
    (f) => f.dir === 'received' && f.event === 'entity:despawn' && despawnEids(f).includes(eid),
  );
  return {
    byeAt: await readDisconnectMark(reader),
    despawnAt: despawn?.at ?? null,
    linkdeadSeen: await linkdead.seen(),
  };
}

/**
 * Kiểm hành vi đóng tab và ghi số đo; trả độ trễ (ms) hoặc `null` khi thiếu mốc của trang A. Chromium (gate và perf): B
 * không bao giờ thấy A ở LINKDEAD (gói `41/game` tới server, gỡ ngay). Firefox và WebKit của Playwright có lúc dỡ trang mà
 * gói client đã giao cho WebSocket trong `pagehide` không tới server (Firefox 2/20, WebKit 3/20 lần khi thử; Chromium 0):
 * server gỡ A theo đường mất kết nối (LINKDEAD rồi hết grace 10 s, D-10), đúng tài liệu cho tab đóng mà không kịp báo;
 * khi đó ghi chú thích `close-without-41` và không có số đo (A-350).
 */
export async function expectCloseTabDespawn(
  testInfo: TestInfo,
  name: string,
  seen: CloseTabObservation,
  load: MachineLoad,
  browserName: string,
): Promise<number | null> {
  expect(seen.despawnAt, 'trang B ghi được entity:despawn của A').not.toBeNull();
  if (seen.linkdeadSeen && browserName !== 'chromium' && !isPerfRun(testInfo)) {
    const note = `${browserName} dỡ trang mà gói 41/game không tới server; A được gỡ sau grace (LINKDEAD, A-350)`;
    testInfo.annotations.push({ type: 'close-without-41', description: `${name}: ${note}` });
    await recordPerf(testInfo, { name, value: null, unit: 'ms', limit: LIMITS.despawn.slaMs, op: '<=', load, note });
    return null;
  }
  expect(seen.linkdeadSeen, 'B không thấy A ở LINKDEAD: server nhận 41/game và gỡ A ngay (D-26)').toBe(false);
  if (seen.byeAt === null || seen.despawnAt === null) {
    const note = 'thiếu mốc 41/game trong localStorage của trang đã đóng (A-344)';
    testInfo.annotations.push({ type: 'measure-missing', description: `${name}: ${note}` });
    await recordPerf(testInfo, { name, value: null, unit: 'ms', limit: LIMITS.despawn.slaMs, op: '<=', load, note });
    if (isPerfRun(testInfo)) expect.soft(seen.byeAt, `${name}: ${note}`).not.toBeNull();
    return null;
  }
  const ms = seen.despawnAt - seen.byeAt;
  await expectTiming(testInfo, name, LIMITS.despawn, ms, { load });
  return ms;
}
