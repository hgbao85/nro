// Quét "không nút giả" (NT1-34, D-07; C10): tìm trong DOM (kể cả phần tử ẩn hay disabled) mọi `data-testid` có đoạn
// thuộc `FORBIDDEN_FEATURE_TIDS`, mọi `aria-label`/`title` và chữ của nút/liên kết có nhãn thuộc
// `FORBIDDEN_FEATURE_LABELS` (tiếng Việt, chuỗi con) hoặc `FORBIDDEN_FEATURE_LABEL_WORDS` (tiếng Anh, ranh giới từ).
// Kèm liệt kê các nút đang hiện và bấm được trong một vùng để spec ánh xạ từng nút với tác dụng thật của nó.
import type { Page } from '@playwright/test';
import { FORBIDDEN_FEATURE_LABEL_WORDS, FORBIDDEN_FEATURE_LABELS, FORBIDDEN_FEATURE_TIDS } from './test-ids';

/** Danh sách vi phạm (rỗng = đạt) ở trạng thái hiện tại của trang. */
export async function forbiddenFeatureHits(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ tids, labels, words }) => {
      const hits: string[] = [];
      for (const el of Array.from(document.querySelectorAll('[data-testid]'))) {
        const id = el.getAttribute('data-testid') ?? '';
        if (id.split('-').some((part) => tids.includes(part))) hits.push(`data-testid="${id}"`);
      }
      const wordRes = words.map((w) => new RegExp(`(^|[^a-z])${w}(s|es)?([^a-z]|$)`, 'i'));
      const check = (where: string, raw: string | null): void => {
        if (raw === null) return;
        const text = raw.toLowerCase();
        for (const label of labels) if (text.includes(label)) hits.push(`${where}: "${raw.trim()}"`);
        for (const re of wordRes) if (re.test(text)) hits.push(`${where}: "${raw.trim()}"`);
      };
      for (const el of Array.from(document.querySelectorAll('[aria-label]'))) {
        check('aria-label', el.getAttribute('aria-label'));
      }
      for (const el of Array.from(document.querySelectorAll('[title]'))) check('title', el.getAttribute('title'));
      const clickable = 'button, a, summary, [role="button"], [role="menuitem"], [role="tab"], [role="link"]';
      for (const el of Array.from(document.querySelectorAll(clickable)))
        check(el.tagName.toLowerCase(), el.textContent);
      return [...new Set(hits)];
    },
    {
      tids: [...FORBIDDEN_FEATURE_TIDS] as string[],
      labels: [...FORBIDDEN_FEATURE_LABELS] as string[],
      words: [...FORBIDDEN_FEATURE_LABEL_WORDS] as string[],
    },
  );
}

/**
 * `data-testid` của các nút đang hiện, bấm được (không disabled) trong `[data-testid=rootTestId]`, sắp xếp; nút thiếu
 * testid được ghi là `(không testid: chữ)` để spec bắt được nút không ánh xạ.
 */
export async function enabledButtons(page: Page, rootTestId: string): Promise<string[]> {
  return page.evaluate((root) => {
    const scope = document.querySelector(`[data-testid="${root}"]`);
    if (scope === null) return [];
    const out: string[] = [];
    for (const el of Array.from(scope.querySelectorAll('button, a[href], [role="button"]'))) {
      if (!(el instanceof HTMLElement)) continue;
      if (el instanceof HTMLButtonElement && el.disabled) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
      out.push(el.getAttribute('data-testid') ?? `(không testid: ${el.textContent?.trim() ?? ''})`);
    }
    return out.sort();
  }, rootTestId);
}
