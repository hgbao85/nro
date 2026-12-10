// Thao tác khung chat qua UI (P1-45; C5, C8.3; NT1-32, NT1-35): Enter ở màn chơi mở ô nhập và focus, gõ, Enter gửi
// (PC: gửi xong trả điều khiển cho nhân vật), Esc thu gọn. Mọi phép đếm dòng lọc `data-channel="map"` và nhãn người gửi
// của chính spec (kênh bản đồ phát cho cả khu, spec khác chạy song song cùng khu, A-347). Chữ lấy từ `vi`.
import { expect, type Locator, type Page } from '@playwright/test';
import { format } from '../../apps/client/src/i18n/format';
import { vi } from '../../apps/client/src/i18n/vi';
import { PAGE_LOG_KEY } from './page-socket-log';
import { TID } from './test-ids';

/** "tên:" của `chat-line-from` (vi.chat.from). */
export function fromPrefix(label: string): string {
  return format(vi.chat.from, { label });
}

/** Enter ở màn chơi (không có cửa sổ mở) → khung mở rộng, `chat-input` được focus. */
export async function openChatWithEnter(page: Page): Promise<Locator> {
  await page.keyboard.press('Enter');
  const input = page.getByTestId(TID.chatInput);
  await expect(input).toBeFocused();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'true');
  return input;
}

/** Mở khung chat bằng nút `chat-toggle` nếu đang thu gọn (không focus ô nhập ở PC, nhân vật vẫn điều khiển được). */
export async function expandChat(page: Page): Promise<void> {
  const root = page.getByTestId(TID.chat);
  if ((await root.getAttribute('data-expanded')) === 'true') return;
  await page.getByTestId(TID.chatToggle).click();
  await expect(root).toHaveAttribute('data-expanded', 'true');
}

/** Enter mở ô nhập, gõ `text`, Enter gửi. Không chờ tin hiện (người gọi tự chờ `chat:message`). */
export async function sendChatWithKeys(page: Page, text: string): Promise<void> {
  const input = await openChatWithEnter(page);
  await input.fill(text);
  await page.keyboard.press('Enter');
}

/** Các dòng kênh bản đồ có tiền tố người gửi `label` (chỉ có khi khung chat mở rộng). */
export function mapLinesFrom(page: Page, label: string): Locator {
  return page
    .getByTestId(TID.chatLog)
    .locator(`[data-testid="${TID.chatLine}"][data-channel="map"]`)
    .filter({ has: page.getByTestId(TID.chatLineFrom).getByText(fromPrefix(label), { exact: true }) });
}

/** Chữ của các dòng kênh bản đồ từ `label`, theo thứ tự hiển thị. */
export async function mapTextsFrom(page: Page, label: string): Promise<string[]> {
  return mapLinesFrom(page, label).getByTestId(TID.chatLineText).allTextContents();
}

/** Số dòng kênh bản đồ từ bất kỳ nhãn nào trong `labels`. */
export async function countMapLinesFrom(page: Page, labels: readonly string[]): Promise<number> {
  let n = 0;
  for (const label of labels) n += await mapLinesFrom(page, label).count();
  return n;
}

const ORDER_KEY = PAGE_LOG_KEY;
const ARMED_KEY = '__e2eArmedPortalChat';

export interface PortalSubmit {
  ok: boolean;
  why: string;
  /** performance.now() của trang lúc phát Enter trong ô chat. */
  submitAt: number;
  /** Từ lúc thấy `map:enter` tới lúc phát Enter (ms). */
  enterToSubmitMs: number;
}

/**
 * Cài sẵn trong trang (cần `installPageSocketOrder` trước khi mở trang), TRƯỚC khi nhân vật chạm cổng: khi frame
 * `map:enter` kế tiếp tới, ngay trong lúc client đang tải map (cổng D-29 đóng) bấm Enter ở màn chơi (mở + focus ô chat)
 * rồi Enter trong ô chat (gửi). Chạy hẳn trong trang nên không lỡ khoảng `loading-map` (≥ 300 ms fade) vì độ trễ của
 * Playwright trên máy bận. Đọc kết quả bằng `armedPortalChatResult`.
 */
export async function armChatOnNextMapEnter(page: Page, timeoutMs = 30_000): Promise<void> {
  await page.evaluate(
    ({ key, armed, limit }) => {
      type Entry = { dir: string; data: string };
      const fail = (why: string) => ({ ok: false, why, submitAt: 0, enterToSubmitMs: 0 });
      const log = (window as unknown as Record<string, unknown>)[key];
      const run = async () => {
        if (!Array.isArray(log)) return fail('thiếu log frame trong trang');
        const entries = log as Entry[];
        const start = entries.length;
        const raf = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const begin = performance.now();
        const isEnter = (e: Entry) => e.dir === 'received' && e.data.startsWith('42/game,["map:enter"');
        while (!entries.slice(start).some(isEnter)) {
          if (performance.now() - begin > limit) return fail('không có map:enter');
          await raf();
        }
        const enterSeen = performance.now();
        const press = (target: EventTarget) =>
          target.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }),
          );
        press(document.body);
        const input = () => document.querySelector('[data-testid="chat-input"]');
        while (document.activeElement === null || document.activeElement !== input()) {
          // Giới hạn chống treo (đồng hồ trang): focus cần một lần React dựng lại, trang bị bỏ đói CPU có thể chậm.
          if (performance.now() - enterSeen > 15_000) return fail('ô chat không được focus');
          await raf();
        }
        const el = input();
        if (el === null) return fail('không có chat-input');
        const submitAt = performance.now();
        press(el);
        return { ok: true, why: '', submitAt, enterToSubmitMs: submitAt - enterSeen };
      };
      (window as unknown as Record<string, unknown>)[armed] = run();
    },
    { key: ORDER_KEY, armed: ARMED_KEY, limit: timeoutMs },
  );
}

/** Kết quả của lần cài `armChatOnNextMapEnter` (chờ tới khi xong). */
export async function armedPortalChatResult(page: Page): Promise<PortalSubmit> {
  return page.evaluate(async (armed) => {
    const pending = (window as unknown as Record<string, unknown>)[armed];
    if (!(pending instanceof Promise)) return { ok: false, why: 'chưa cài', submitAt: 0, enterToSubmitMs: 0 };
    return (await pending) as PortalSubmit;
  }, ARMED_KEY);
}

export interface BurstSend {
  text: string;
  /** performance.now() của trang ngay trước khi phát Enter trong ô chat (≈ mốc gửi `sentAt` của client). */
  t: number;
  /** Lúc ô nhập được xoá sau ack ok; `null` với tin cuối (có thể bị chặn). */
  clearedAt: number | null;
}

export interface BurstResult {
  sends: BurstSend[];
  /** `data-code` của `chat-notice` sau tin cuối, `null` nếu tin cuối được gửi đi. */
  noticeCode: string | null;
  /** `data-until` của thông báo (performance.now() của trang), nếu có. */
  until: number | null;
  /** Chữ của thông báo lúc vừa hiện (đếm ngược hết thì thông báo tự ẩn, nên đọc ngay trong trang). */
  noticeText: string;
  /** Giá trị ô nhập sau tin cuối. */
  lastValue: string;
}

/**
 * Gửi liền một loạt tin NGAY TRONG TRANG (QA-P1-12): mỗi tin = Enter ở màn chơi (mở + focus ô chat, A-308) nếu ô chưa
 * được focus, đặt chữ qua setter gốc + sự kiện `input` (như gõ), Enter trong ô; chờ ack ok xoá ô rồi mới gửi tin kế
 * (client bỏ Enter khi đang chờ ack). Tin cuối không chờ ack: chờ tới khi có `chat-notice[data-code]` hoặc ô được xoá.
 * Không có vòng đi về của Playwright giữa các tin, nên cả loạt nằm gọn trong cửa sổ hạn mức kể cả khi máy bận;
 * người gọi vẫn kiểm mốc `t` để biết loạt có nằm trong cửa sổ không.
 */
export async function chatBurstInPage(page: Page, texts: readonly string[], timeoutMs: number): Promise<BurstResult> {
  return page.evaluate(
    async ({ texts: all, limit }) => {
      const raf = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const input = () => document.querySelector<HTMLInputElement>('[data-testid="chat-input"]');
      const notice = () => document.querySelector('[data-testid="chat-notice"]');
      const until = async (cond: () => boolean, what: string): Promise<void> => {
        const t0 = performance.now();
        while (!cond()) {
          if (performance.now() - t0 > limit) throw new Error(`chatBurstInPage: hết hạn chờ ${what}`);
          await raf();
        }
      };
      const press = (target: EventTarget) =>
        target.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }),
        );
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setValue === undefined) throw new Error('chatBurstInPage: không có setter value');
      const sends: BurstSend[] = [];
      for (let i = 0; i < all.length; i += 1) {
        const text = all[i] ?? '';
        if (document.activeElement === null || document.activeElement !== input()) {
          press(document.body);
          await until(() => input() !== null && document.activeElement === input(), 'ô chat được focus');
        }
        const el = input();
        if (el === null) throw new Error('chatBurstInPage: không có chat-input');
        setValue.call(el, text);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await until(() => input()?.value === text, `ô chat có "${text}"`);
        const t = performance.now();
        press(el);
        if (i < all.length - 1) {
          await until(() => input()?.value === '', `ack ok của "${text}"`);
          sends.push({ text, t, clearedAt: performance.now() });
        } else {
          sends.push({ text, t, clearedAt: null });
          await until(() => notice()?.getAttribute('data-code') != null || input()?.value === '', 'tin cuối');
        }
      }
      const code = notice()?.getAttribute('data-code') ?? null;
      const untilAttr = notice()?.getAttribute('data-until') ?? null;
      return {
        sends,
        noticeCode: code,
        until: untilAttr === null ? null : Number(untilAttr),
        noticeText: notice()?.textContent?.trim() ?? '',
        lastValue: input()?.value ?? '',
      };
    },
    { texts: [...texts], limit: timeoutMs },
  );
}
