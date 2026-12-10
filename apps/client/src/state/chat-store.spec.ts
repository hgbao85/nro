// P1-45 — chat-store (A-93, A-307, A-291): tối đa 100 dòng, kênh lạ → system, dòng system không tính tin mới và không
// vào xem nhanh, đánh dấu tin của mình, tin mới/mở rộng, hạn mức từ welcome (mặc định khi thiếu), cửa sổ trượt của
// `markSent`, reset giữ id tăng dần.
import {
  CHAT_MAX_LEN,
  CHAT_RATE_COUNT,
  CHAT_RATE_WINDOW_MS,
  type ChatMessagePayload,
  type SessionLimits,
} from '@dw/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_LOG_MAX_LINES,
  CHAT_PEEK_MAX_LINES,
  CHAT_PEEK_MS,
  createChatStore,
  DEFAULT_CHAT_LIMITS,
  peekLines,
  type ChatStore,
} from './chat-store';

const SELF = 17;
const mapMsg = (text: string, eid = 42, name = 'Lam_Phong'): ChatMessagePayload => ({
  channel: 'map',
  from: { eid, name },
  text,
  ts: 1_795_770_000_000,
});
const systemMsg = (text: string): ChatMessagePayload => ({ channel: 'system', text, ts: 1_795_770_000_000 });

let store: ChatStore;
const s = () => store.getState();
const push = (p: ChatMessagePayload, now = 0, selfEid: number | null = SELF) => s().push(p, { selfEid, now });

/** Payload từ server có thể sai kiểu: test đưa vào như dữ liệu chưa kiểm. */
const untrusted = (raw: Record<string, unknown>): ChatMessagePayload => raw as unknown as ChatMessagePayload;

beforeEach(() => {
  store = createChatStore();
});

describe('chat-store — dòng tin', () => {
  it('giữ nguyên văn tên và chữ (kể cả thẻ HTML), đánh dấu tin của mình theo eid lúc nhận', () => {
    push(mapMsg('<img src=x onerror=alert(1)>', 42, 'A<b>'), 5);
    push(mapMsg('của mình', SELF, 'Toi'), 6);
    push(mapMsg('chưa có eid'), 7, null);
    const [a, b, c] = s().lines;
    expect(a).toMatchObject({ channel: 'map', fromEid: 42, fromLabel: 'A<b>', text: '<img src=x onerror=alert(1)>' });
    expect(a).toMatchObject({ mine: false, receivedAt: 5, ts: 1_795_770_000_000 });
    expect(b?.mine).toBe(true);
    expect(c?.mine).toBe(false);
  });

  it(`giữ ${CHAT_LOG_MAX_LINES} dòng mới nhất, tính cả dòng system`, () => {
    for (let i = 0; i < CHAT_LOG_MAX_LINES; i += 1) push(mapMsg(`m${i}`));
    push(systemMsg('bảo trì'));
    expect(s().lines).toHaveLength(CHAT_LOG_MAX_LINES);
    expect(s().lines[0]?.text).toBe('m1');
    expect(s().lines.at(-1)).toMatchObject({ channel: 'system', text: 'bảo trì' });
  });

  it('kênh lạ → system không có người gửi; system bỏ `from`; map có `from` hỏng → không có người gửi', () => {
    push(untrusted({ channel: 'world', from: { eid: 9, name: 'X' }, text: 'kênh mới', ts: 1 }));
    push(untrusted({ channel: 'system', from: { eid: 9, name: 'X' }, text: 'hệ thống', ts: 1 }));
    push(untrusted({ channel: 'map', from: { eid: '9', name: 'X' }, text: 'eid chuỗi', ts: 1 }));
    expect(s().lines.map((l) => [l.channel, l.fromEid, l.fromLabel])).toEqual([
      ['system', null, null],
      ['system', null, null],
      ['map', null, null],
    ]);
  });

  it('text không phải chuỗi → bỏ; ts hỏng → 0', () => {
    push(untrusted({ channel: 'map', from: { eid: 1, name: 'A' }, text: 5, ts: 1 }));
    push(untrusted({ channel: 'map', from: { eid: 1, name: 'A' }, text: 'ok', ts: 'x' }));
    expect(s().lines).toHaveLength(1);
    expect(s().lines[0]?.ts).toBe(0);
  });
});

describe('chat-store — tin mới, xem nhanh, mở rộng', () => {
  it('tin mới chỉ đếm tin kênh map của người khác khi đang thu gọn; mở rộng thì về 0', () => {
    push(mapMsg('a'));
    push(mapMsg('mine', SELF));
    push(systemMsg('bảo trì'));
    push(untrusted({ channel: 'party', text: 'kênh lạ', ts: 1 }));
    expect(s().unread).toBe(1);
    s().expand();
    expect(s().unread).toBe(0);
    push(mapMsg('b'));
    expect(s().unread).toBe(0);
    s().collapse();
    push(mapMsg('c'));
    expect(s().unread).toBe(1);
  });

  it(`peekLines: ≤ ${CHAT_PEEK_MAX_LINES} dòng map mới nhất trong ${CHAT_PEEK_MS} ms, cũ → mới, không có dòng system`, () => {
    push(mapMsg('cũ'), 0);
    push(mapMsg('m1'), 1_000);
    push(systemMsg('hệ thống'), 1_500);
    push(mapMsg('m2'), 2_000);
    push(mapMsg('m3'), 3_000);
    push(mapMsg('m4'), 4_000);
    expect(peekLines(s(), 4_000).map((l) => l.text)).toEqual(['m2', 'm3', 'm4']);
    expect(peekLines(s(), 2_000 + CHAT_PEEK_MS - 1).map((l) => l.text)).toEqual(['m2', 'm3', 'm4']);
    expect(peekLines(s(), 2_000 + CHAT_PEEK_MS).map((l) => l.text)).toEqual(['m3', 'm4']);
    expect(peekLines(s(), 4_000 + CHAT_PEEK_MS)).toEqual([]);
    const onlySystem = createChatStore();
    onlySystem.getState().push(systemMsg('x'), { selfEid: SELF, now: 0 });
    expect(peekLines(onlySystem.getState(), 0)).toEqual([]);
  });

  it('toggle/collapse/requestInput; collapse thôi gõ; setTyping không đổi state khi trùng giá trị', () => {
    s().toggle();
    expect(s().expanded).toBe(true);
    s().setTyping(true);
    s().toggle();
    expect(s()).toMatchObject({ expanded: false, typing: false });
    push(mapMsg('a'));
    s().requestInput();
    expect(s()).toMatchObject({ expanded: true, unread: 0, focusNonce: 1 });
    s().requestInput();
    expect(s().focusNonce).toBe(2);
    const before = s();
    s().setTyping(false);
    expect(s()).toBe(before);
  });
});

describe('chat-store — gửi', () => {
  it('setLimits: welcome.limits → hạn mức; thiếu hoặc hỏng → hằng của @dw/shared', () => {
    expect(s().limits).toEqual({ maxLen: CHAT_MAX_LEN, rateCount: CHAT_RATE_COUNT, rateWindowMs: CHAT_RATE_WINDOW_MS });
    const limits: SessionLimits = { chatMaxLen: 150, chatRateCount: 3, chatRateWindowMs: 6_000, inputMaxPerSec: 25 };
    s().setLimits(limits);
    expect(s().limits).toEqual({ maxLen: 150, rateCount: 3, rateWindowMs: 6_000 });
    s().setLimits(undefined);
    expect(s().limits).toEqual(DEFAULT_CHAT_LIMITS);
    s().setLimits({ chatMaxLen: 0, chatRateCount: 2.5, chatRateWindowMs: -1, inputMaxPerSec: 25 });
    expect(s().limits).toEqual(DEFAULT_CHAT_LIMITS);
  });

  it('markSent giữ các mốc trong cửa sổ trượt; mốc cũ đúng bằng cửa sổ đã hết hạn', () => {
    s().setLimits({ chatMaxLen: 200, chatRateCount: 5, chatRateWindowMs: 10_000, inputMaxPerSec: 25 });
    s().markSent(0);
    s().markSent(4_000);
    s().markSent(9_999);
    expect(s().sentAt).toEqual([0, 4_000, 9_999]);
    s().markSent(10_000);
    expect(s().sentAt).toEqual([4_000, 9_999, 10_000]);
    s().markSent(30_000);
    expect(s().sentAt).toEqual([30_000]);
  });

  it('setDraft xoá thông báo tĩnh, giữ RATE_LIMITED đang đếm ngược; draft trùng không đổi state', () => {
    s().setNotice({ code: 'SEND_FAILED', until: null });
    s().setDraft('a');
    expect(s()).toMatchObject({ draft: 'a', notice: null });
    s().setNotice({ code: 'RATE_LIMITED', until: 5_300 });
    s().setDraft('ab');
    expect(s().notice).toEqual({ code: 'RATE_LIMITED', until: 5_300 });
    const before = s();
    s().setDraft('ab');
    expect(s()).toBe(before);
    s().setPending(true);
    expect(s().pending).toBe(true);
  });

  it('reset về trạng thái đầu nhưng id dòng vẫn tăng tiếp', () => {
    push(mapMsg('a'));
    push(mapMsg('b'));
    s().setLimits({ chatMaxLen: 50, chatRateCount: 2, chatRateWindowMs: 1_000, inputMaxPerSec: 25 });
    s().requestInput();
    s().setDraft('nháp');
    s().markSent(1);
    s().reset();
    expect(s()).toMatchObject({
      lines: [],
      expanded: false,
      typing: false,
      draft: '',
      pending: false,
      notice: null,
      unread: 0,
      sentAt: [],
      limits: DEFAULT_CHAT_LIMITS,
    });
    push(mapMsg('c'));
    expect(s().lines[0]?.id).toBe(3);
  });
});
