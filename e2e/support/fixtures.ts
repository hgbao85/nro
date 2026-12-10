// `test`/`expect` của mọi spec thế giới (A-314). Fixture tự động `cleanLeave`: sau mỗi test, với mọi trang của
// context mặc định và của các context đã `trackContext(ctx)`, nếu `__DW_DEBUG__` cho thấy socket game còn sống thì phát
// `pagehide` trong trang (→ `GameSocket.suspendForPageHide` → gói `41/game`, server lưu và gỡ entity ngay, D-26) rồi
// chờ ≤ 2 s tới khi `connection === 'closed'`. Không spec nào để lại entity `LINKDEAD` 10 s trong khu dùng chung
// (khác với đóng context: WebSocket bị cắt ngang, server thấy `transport close` và giữ entity hết grace).
// Thứ tự dọn: hook `beforeCleanLeave` (ws-control nhả lần nối lại đang giữ) → pagehide từng trang → đóng context đã
// theo dõi. Lỗi khi dọn chỉ ghi chú thích vào báo cáo, không làm đỏ test.
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

const LEAVE_WAIT_MS = 2_000;
/** Trạng thái socket còn có thể giữ entity trên server (PROTOCOL.md mục 13.1). */
const LIVE_STATES: readonly string[] = ['connecting', 'loading-map', 'active', 'reconnecting'];

const tracked = new Set<BrowserContext>();
const beforeLeave: Array<() => Promise<void> | void> = [];

/** Context tự tạo trong test: fixture dọn trang của nó rồi đóng nó (spec không tự `close()`). */
export function trackContext(ctx: BrowserContext): BrowserContext {
  tracked.add(ctx);
  return ctx;
}

/** Việc chạy trước khi phát `pagehide` (ví dụ ws-control nhả lần nối lại đang bị giữ). */
export function beforeCleanLeave(fn: () => Promise<void> | void): void {
  beforeLeave.push(fn);
}

interface LeaveResult {
  url: string;
  before: string | null;
  after: string | null;
}

function pagesOf(ctx: BrowserContext): Page[] {
  try {
    return ctx.pages().filter((p) => !p.isClosed());
  } catch {
    return [];
  }
}

/** Trang quá tải có thể không trả lời: mỗi lần gọi vào trang khi dọn có hạn riêng. */
const CALL_LIMIT_MS = 5_000;
/**
 * Hạn riêng của phần dọn (không tính vào hạn của test): đóng 2–3 context chơi game kèm trace `retain-on-failure` trên
 * máy 100 % CPU đo được 25–50 s mỗi context.
 */
const CLEANUP_LIMIT_MS = 180_000;

function withLimit<T>(work: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    work.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), CALL_LIMIT_MS)),
  ]);
}

async function readConnection(page: Page): Promise<string | null> {
  return withLimit(
    page.evaluate(() => (window as DebugWindow).__DW_DEBUG__?.connection ?? null),
    null,
  );
}

/** Phát `pagehide` nếu socket game còn sống, rồi chờ tới khi khung debug báo `closed` (hoặc trang rời màn Game). */
async function leavePage(page: Page): Promise<LeaveResult | null> {
  const before = await readConnection(page);
  if (before === null || !LIVE_STATES.includes(before)) return null;
  await withLimit(
    page.evaluate(() => window.dispatchEvent(new Event('pagehide'))),
    false,
  );
  await withLimit(
    page.waitForFunction(
      () => {
        const c = (window as DebugWindow).__DW_DEBUG__?.connection ?? null;
        return c === null || c === 'closed';
      },
      undefined,
      { timeout: LEAVE_WAIT_MS, polling: 50 },
    ),
    null,
  );
  return { url: page.url(), before, after: await readConnection(page) };
}

export const test = base.extend<{ cleanLeave: void }>({
  cleanLeave: [
    async ({ context }, use, testInfo) => {
      tracked.clear();
      beforeLeave.length = 0;
      await use();
      const notes: string[] = [];
      for (const fn of beforeLeave.splice(0)) {
        try {
          await fn();
        } catch (err) {
          notes.push(`beforeCleanLeave: ${String(err)}`);
        }
      }
      const contexts = [context, ...tracked];
      for (const ctx of contexts) {
        for (const page of pagesOf(ctx)) {
          const result = await leavePage(page);
          if (result !== null && result.after !== null && result.after !== 'closed') {
            notes.push(`${result.url}: ${result.before} → ${result.after} sau ${LEAVE_WAIT_MS} ms`);
          }
        }
      }
      // Đóng song song: mỗi context còn phải dừng và ghi trace (khung hình WebGL), máy bận có thể mất tới gần 1 phút.
      await Promise.all([...tracked].map((ctx) => ctx.close().catch(() => undefined)));
      tracked.clear();
      if (notes.length > 0) testInfo.annotations.push({ type: 'clean-leave', description: notes.join(' | ') });
    },
    { auto: true, timeout: CLEANUP_LIMIT_MS },
  ],
});

export { expect };
