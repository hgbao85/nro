// Gọi công cụ dev `POST /api/dev/characters/:id/stats` (D-16, P1-24, PROTOCOL.md mục 10.5) TỪ TRONG TRANG và đo thời
// gian tới khi HUD đổi bằng MutationObserver (NT1-33: HUD đổi ≤ 500 ms). Mốc t0 = ngay trước `fetch`, t1 = lúc thuộc
// tính được theo dõi mang giá trị mong đợi; cả hai là performance.now() của trang, nên độ trễ của Playwright không
// lẫn vào số đo. Access token lấy từ lúc đăng ký qua API (một phiên riêng của cùng tài khoản, Bearer).
import type { Page } from '@playwright/test';
import type { DevSetStatsRequest } from '../../packages/shared/src/protocol/rest-payloads';

export interface DomWatch {
  /** `data-testid` của phần tử cần theo dõi (ví dụ `hud-hp-bar`). */
  testId: string;
  attribute: string;
  /** Giá trị thuộc tính khi HUD đã đổi; phải khác giá trị hiện tại. */
  expected: string;
}

export interface SetStatsResult {
  status: number;
  body: unknown;
  /** t(fetch xong) − t0. */
  responseMs: number;
  /** t(HUD đổi) − t0; `null` nếu HUD không đổi trong `timeoutMs`. */
  domLatencyMs: number | null;
}

export async function setStatsInPage(
  page: Page,
  characterId: string,
  body: DevSetStatsRequest,
  options: { token: string; watch: DomWatch; timeoutMs?: number },
): Promise<SetStatsResult> {
  return page.evaluate(
    async ({ url, token, body, watch, timeoutMs }) => {
      const selector = `[data-testid="${watch.testId}"]`;
      const read = (): string | null => document.querySelector(selector)?.getAttribute(watch.attribute) ?? null;
      if (read() === watch.expected) {
        throw new Error(`${watch.testId}[${watch.attribute}] đã bằng "${watch.expected}" trước khi gọi công cụ dev`);
      }
      const t0 = performance.now();
      const mark: { changedAt: number | null } = { changedAt: null };
      const changed = new Promise<void>((resolve) => {
        // Theo dõi cả cây: HUD có thể dựng lại phần tử thay vì chỉ đổi thuộc tính.
        const observer = new MutationObserver(() => {
          if (read() !== watch.expected) return;
          mark.changedAt = performance.now();
          observer.disconnect();
          resolve();
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: [watch.attribute],
        });
        setTimeout(() => {
          observer.disconnect();
          resolve();
        }, timeoutMs);
      });
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const responseMs = performance.now() - t0;
      const text = await res.text();
      let parsed: unknown = null;
      try {
        parsed = text === '' ? null : (JSON.parse(text) as unknown);
      } catch {
        parsed = text;
      }
      if (res.ok) await changed; // lỗi HTTP: HUD sẽ không đổi, không chờ hết hạn
      const domLatencyMs = mark.changedAt === null ? null : mark.changedAt - t0;
      return { status: res.status, body: parsed, responseMs, domLatencyMs };
    },
    {
      url: `/api/dev/characters/${encodeURIComponent(characterId)}/stats`,
      token: options.token,
      body,
      watch: options.watch,
      timeoutMs: options.timeoutMs ?? 5_000,
    },
  );
}
