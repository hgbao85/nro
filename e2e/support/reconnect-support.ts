// Hàm phụ của reconnect.spec.ts (NT1-30, NT1-51): cờ của entity người khác ghi trong trang, độ lệch spawn sau khi nối lại,
// chờ theo đồng hồ trang, chuỗi trạng thái lớp phủ.
import { expect, test, type Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };
type Bag = Record<string, unknown>;

/**
 * Ghi trong trang, mỗi frame, từ lúc gọi: entity mang nhãn `label` có lúc nào bật cờ `flag` không (ví dụ LINKDEAD khi
 * người đó mất kết nối). Không lỡ khoảng cờ bật ngắn dù Playwright đọc chậm.
 */
export async function watchEntityFlag(page: Page, label: string, flag: number): Promise<{ seen(): Promise<boolean> }> {
  const key = `__e2eFlag_${flag}`;
  await page.evaluate(
    ({ key: k, label: name, flag: bit }) => {
      const w = window as unknown as DebugWindow & Bag;
      const state = { seen: false };
      w[k] = state;
      const tick = (): void => {
        const e = w.__DW_DEBUG__?.entities.find((x) => x.name === name);
        if (e !== undefined && (e.flags & bit) !== 0) state.seen = true;
        if (!state.seen) requestAnimationFrame(tick);
      };
      tick();
    },
    { key, label, flag },
  );
  return {
    seen: () =>
      page.evaluate((k) => ((window as unknown as Bag)[k] as { seen: boolean } | undefined)?.seen === true, key),
  };
}

/**
 * Điều kiện trước của mọi kịch bản mất kết nối: socket `active` và lớp phủ mất kết nối đã ẩn. Máy bận có thể vừa có
 * một lần nối lại thoáng qua sau khi vào thế giới; nếu pha `reconnected` (1,5 s) còn hiện, bộ ghi trong trang cài lúc đó
 * sẽ thấy nó trước cả kịch bản (QA-P1-12). Xét trong trang mỗi frame.
 */
export async function waitConnectionSettled(page: Page, overlayTestId: string, timeoutMs: number): Promise<void> {
  await page.waitForFunction(
    (id) =>
      (window as DebugWindow).__DW_DEBUG__?.connection === 'active' &&
      document.querySelector(`[data-testid="${id}"]`) === null,
    overlayTestId,
    { polling: 'raf', timeout: timeoutMs },
  );
}

/**
 * Chờ lớp phủ mất kết nối ẩn sau khi nối lại. Hết hạn thì đính kèm `overlay-stuck` (nhật ký `data-state` trong trang,
 * thuộc tính hiện tại của lớp phủ, trạng thái kết nối) để chẩn đoán, rồi ném lỗi như `toHaveCount`.
 */
export async function expectOverlayHidden(
  page: Page,
  overlayTestId: string,
  states: { read(): Promise<unknown> },
  timeoutMs: number,
): Promise<void> {
  try {
    await expect(page.getByTestId(overlayTestId)).toHaveCount(0, { timeout: timeoutMs });
  } catch (error) {
    const overlay = await page
      .getByTestId(overlayTestId)
      .evaluateAll((els) =>
        els.map((e) => ({ attrs: e.getAttributeNames().map((n) => [n, e.getAttribute(n)]), text: e.textContent })),
      );
    const debug = await page.evaluate(() => {
      const d = (window as DebugWindow).__DW_DEBUG__ ?? null;
      return d === null ? null : { connection: d.connection, session: d.session, transition: d.transition };
    });
    const body = JSON.stringify({ states: await states.read(), overlay, debug }, null, 2);
    await test.info().attach('overlay-stuck', { body, contentType: 'application/json' });
    throw error;
  }
}

/** Độ lệch giữa spawn của `session.enter` (sau khi nối lại) và vị trí `before`. */
export function spawnOffset(d: DwDebugSnapshot, before: { x: number; y: number }): number {
  const enter = d.session.enter;
  if (enter === null) throw new Error('thiếu session.enter');
  return Math.hypot(enter.spawn.x - before.x, enter.spawn.y - before.y);
}

/** Chờ tới khi đồng hồ của trang (performance.now()) đạt `t`. */
export async function untilPageTime(page: Page, t: number, timeoutMs: number): Promise<void> {
  await page.waitForFunction((at) => performance.now() >= at, t, { timeout: timeoutMs });
}

/** Thứ tự các giá trị (bỏ lặp liền kề) mà `data-state` của lớp phủ đã có, `null` = lớp phủ ẩn. */
export function sequenceOf(changes: readonly { value: string | null }[]): (string | null)[] {
  const out: (string | null)[] = [];
  for (const c of changes) if (out.length === 0 || out[out.length - 1] !== c.value) out.push(c.value);
  return out;
}
