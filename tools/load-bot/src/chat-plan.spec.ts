import { CHAT_RATE_COUNT, CHAT_RATE_WINDOW_MS, checkChatText } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { CHAT_CAP_COUNT, CHAT_CAP_WINDOW_MS, CHAT_TEXTS, initialChatPlan, nextChat } from './chat-plan';
import { createRng } from './rng';

/** Gọi nextChat mỗi 50 ms trong `ms`; trả thời điểm các tin đã gửi và nội dung. */
function run(everySec: number, ms: number, seed = 1): { at: number[]; texts: string[] } {
  const rng = createRng(seed);
  let plan = initialChatPlan(rng, everySec, 0);
  const at: number[] = [];
  const texts: string[] = [];
  for (let t = 0; t <= ms; t += 50) {
    const r = nextChat(plan, t, rng, everySec);
    plan = r.plan;
    if (r.text !== null) {
      at.push(t);
      texts.push(r.text);
    }
  }
  return { at, texts };
}

describe('chat-plan', () => {
  it('trần phía bot thấp hơn giới hạn chat của server (D-11)', () => {
    expect(CHAT_CAP_COUNT).toBeLessThan(CHAT_RATE_COUNT);
    expect(CHAT_CAP_WINDOW_MS).toBe(CHAT_RATE_WINDOW_MS);
  });

  it('--chat-every 0 → không bao giờ chat', () => {
    expect(run(0, 600_000).at).toEqual([]);
  });

  it('khoảng cách trung bình gần --chat-every', () => {
    const { at } = run(30, 3_600_000 * 3);
    const mean = (at[at.length - 1] ?? 0) / at.length / 1000;
    expect(mean).toBeGreaterThan(30 * 0.85);
    expect(mean).toBeLessThan(30 * 1.15);
  });

  it('không quá 4 tin trong mọi cửa sổ 10 s kể cả khi lịch dày', () => {
    const { at } = run(0.01, 60_000);
    expect(at.length).toBeGreaterThan(10);
    for (const t of at) expect(at.filter((x) => x >= t && x < t + CHAT_CAP_WINDOW_MS).length).toBeLessThanOrEqual(4);
  });

  it('nội dung trung tính kèm số thứ tự, hợp lệ với luật chat', () => {
    const { texts } = run(1, 20_000);
    texts.forEach((text, i) => {
      expect(text.endsWith(` #${i + 1}`)).toBe(true);
      expect(CHAT_TEXTS.some((base) => text.startsWith(base))).toBe(true);
      expect(checkChatText(text).ok).toBe(true);
    });
  });
});
