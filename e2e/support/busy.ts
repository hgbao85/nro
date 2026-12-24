// Máy chủ bị bỏ đói CPU (QA-P1-12, A-349): handshake quá hạn 8 s → `INTERNAL` (A-196), giao dịch DB quá hạn chờ → 503.
// Đó là phản hồi "máy chủ bận" đúng thiết kế, không phải hành vi đang kiểm. Người chơi sẽ bấm "Thử lại" hoặc bấm lại;
// test cũng làm vậy (có giới hạn số lần) và ghi chú thích `busy-retry`. Kịch bản mà kết quả phụ thuộc việc server xử lý
// kịp (ví dụ resume trong grace 10 s) thì lượt có handshake bị từ chối vì bận là lượt chưa đủ điều kiện, phải làm lại.
// "Bận" chỉ là khi server từ chối RÕ (mã ở `BUSY_CODES`) hoặc ping trước lượt chưa lần nào ổn: welcome tới muộn mà không
// resume khi ping trước lượt bình thường là LỖI, không được làm lại (QA-P1-16; quy tắc ở support/reconnect-round.ts).
import { errors, expect, test, type Page } from '@playwright/test';
import { vi } from '../../apps/client/src/i18n/vi';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import type { SocketFrame } from './socket-frames';
import { TID } from './test-ids';

/** Chữ của khung `game-error` / `settings-error` khi server quá bận. */
export const BUSY_SERVER_TEXTS: readonly string[] = [vi.errors.INTERNAL, vi.errors.SERVICE_UNAVAILABLE];
/** Mã `connect_error` / phản hồi REST của server quá bận. */
const BUSY_CODES: readonly string[] = ['INTERNAL', 'SERVICE_UNAVAILABLE'];
/** Số lần bấm lại tối đa cho một bước. */
export const BUSY_RETRIES = 3;

export function noteBusyRetry(what: string): void {
  test.info().annotations.push({ type: 'busy-retry', description: what });
}

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

/**
 * Chờ màn Game nối lại xong sau một lần mất kết nối: socket `active`, đã qua fade-in và có `session:welcome` mới (số
 * welcome tăng, hoặc màn Game đã dựng lại sau khi bấm "Thử lại"). Điều kiện xét NGAY TRONG TRANG mỗi frame (máy bận,
 * kết nối có thể chỉ `active` một lúc rồi rơi lại; đọc từ Playwright có thể lỡ). Khung `game-error` "máy chủ bận" (client
 * đã tự thử 5 lần) thì bấm "Thử lại", tối đa `BUSY_RETRIES` lần; lỗi khác thì ném lỗi.
 */
export async function waitReconnected(
  page: Page,
  welcomesBefore: number,
  timeoutMs: number,
): Promise<{ frame: DwDebugSnapshot; busyRetries: number }> {
  let busyRetries = 0;
  for (;;) {
    const handle = await page.waitForFunction(
      ({ before, retried }) => {
        const err = document.querySelector('[data-testid="game-error-message"]');
        if (err !== null) return { kind: 'error' as const, text: (err.textContent ?? '').trim() };
        const d = (window as DebugWindow).__DW_DEBUG__ ?? null;
        if (d === null) return false;
        const fresh = d.session.welcomes > before || (retried && d.session.welcomes > 0);
        if (fresh && d.connection === 'active' && d.transition.phase === 'shown') return { kind: 'ok' as const, d };
        return false;
      },
      { before: welcomesBefore, retried: busyRetries > 0 },
      { polling: 'raf', timeout: timeoutMs },
    );
    const result = (await handle.jsonValue()) as { kind: 'ok'; d: DwDebugSnapshot } | { kind: 'error'; text: string };
    await handle.dispose();
    if (result.kind === 'ok') return { frame: result.d, busyRetries };
    if (!BUSY_SERVER_TEXTS.includes(result.text) || busyRetries >= BUSY_RETRIES) {
      throw new Error(`Màn Game báo lỗi khi nối lại: ${result.text} (đã thử lại ${busyRetries} lần)`);
    }
    busyRetries += 1;
    noteBusyRetry(`nối lại: "${result.text}", bấm Thử lại lần ${busyRetries}`);
    await page.getByTestId(TID.gameRetry).click();
    await expect(page.getByTestId(TID.gameErrorMessage)).toHaveCount(0);
  }
}

/**
 * Chờ một lúc server trả lời nhanh trước kịch bản mà kết quả phụ thuộc việc server xử lý kịp (NT1-30: resume trong
 * grace 10 s): `__DW_DEBUG__.pingMs` (trung vị 5 lần `time:ping` gần nhất, mỗi 2 s) ≤ `maxPingMs`. Là điều kiện trước,
 * không phải phép kiểm: hết `timeoutMs` thì trả `null` và kịch bản vẫn chạy; chỉ khi đó lượt không resume kịp mới được
 * làm lại (support/reconnect-round.ts). Có số ping thì kết quả của lượt là kết quả của test (QA-P1-16).
 */
export async function waitServerResponsive(page: Page, maxPingMs: number, timeoutMs: number): Promise<number | null> {
  try {
    const handle = await page.waitForFunction(
      (max) => {
        const ping = (window as DebugWindow).__DW_DEBUG__?.pingMs ?? null;
        return ping !== null && ping <= max ? ping : false;
      },
      maxPingMs,
      { polling: 250, timeout: timeoutMs },
    );
    const ping = (await handle.jsonValue()) as number;
    await handle.dispose();
    return ping;
  } catch (error) {
    if (error instanceof errors.TimeoutError) return null;
    throw error;
  }
}

/** Trong log trang (từ mốc `afterT`), server có từ chối handshake vì bận không (`44/game` mã INTERNAL / 503). */
export function busyRejectionsAfter(frames: readonly SocketFrame[], afterT: number): number {
  return frames.filter((f) => {
    if (f.type !== 'connect-error' || f.dir !== 'received' || f.at <= afterT) return false;
    const p = f.args[0];
    if (typeof p !== 'object' || p === null) return false;
    const data = (p as { data?: { code?: unknown }; message?: unknown }).data;
    const code = typeof data?.code === 'string' ? data.code : (p as { message?: unknown }).message;
    return typeof code === 'string' && BUSY_CODES.includes(code);
  }).length;
}
