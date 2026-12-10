// Chữ của khung chat (C5.1): bộ đếm theo code point sau chuẩn hoá (như server), đếm ngược làm tròn lên, thông báo
// theo mã, tiền tố dòng (tên người gửi giữ nguyên văn, không bị diễn giải như mẫu), huy hiệu tin mới.
import { CHAT_MAX_LEN } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { vi as text } from '../../i18n/vi';
import type { ChatNotice } from '../../state/chat-store';
import { countdownSeconds, counterText, draftLength, linePrefix, noticeText, unreadBadgeText } from './chat-format';

describe('draftLength', () => {
  it('đếm code point sau normalizeChatText', () => {
    expect(draftLength('')).toBe(0);
    expect(draftLength('   ')).toBe(0);
    expect(draftLength('  xin   chào \n bạn  ')).toBe('xin chào bạn'.length);
    expect(draftLength('😀😀')).toBe(2); // 4 code unit UTF-16, 2 code point
    expect(draftLength('a​b‮c')).toBe(3); // zero-width, đảo chiều bị bỏ
  });
});

describe('counterText', () => {
  it('"n/max"', () => {
    expect(counterText(0, CHAT_MAX_LEN)).toBe(`0/${CHAT_MAX_LEN}`);
    expect(counterText(201, 200)).toBe('201/200');
  });
});

describe('countdownSeconds', () => {
  it('ceil((until − now) / 1000), không âm', () => {
    expect(countdownSeconds(10_300, 0)).toBe(11);
    expect(countdownSeconds(10_000, 0)).toBe(10);
    expect(countdownSeconds(10_000, 9_999)).toBe(1);
    expect(countdownSeconds(10_000, 10_000)).toBe(0);
    expect(countdownSeconds(10_000, 12_000)).toBe(0);
  });
});

describe('noticeText', () => {
  const at = (code: ChatNotice['code'], until: number | null = null): ChatNotice => ({ code, until });

  it('RATE_LIMITED đếm ngược số giây còn lại', () => {
    expect(noticeText(at('RATE_LIMITED', 2_500), 0, 200)).toBe('Bạn gửi tin quá nhanh, thử lại sau 3 giây.');
    expect(noticeText(at('RATE_LIMITED', 2_500), 1_500, 200)).toBe('Bạn gửi tin quá nhanh, thử lại sau 1 giây.');
    expect(noticeText(at('RATE_LIMITED'), 0, 200)).toBe('Bạn gửi tin quá nhanh, thử lại sau 0 giây.');
  });

  it('CHAT_TOO_LONG dùng giới hạn đang áp dụng', () => {
    expect(noticeText(at('CHAT_TOO_LONG'), 0, 200)).toBe('Tin nhắn dài quá 200 ký tự.');
    expect(noticeText(at('CHAT_TOO_LONG'), 0, 50)).toBe('Tin nhắn dài quá 50 ký tự.');
  });

  it('mã còn lại lấy nguyên chuỗi của vi.chat.notice', () => {
    expect(noticeText(at('CHAT_EMPTY'), 0, 200)).toBe(text.chat.notice.CHAT_EMPTY);
    expect(noticeText(at('OFFLINE'), 0, 200)).toBe(text.chat.notice.OFFLINE);
    expect(noticeText(at('SEND_FAILED'), 0, 200)).toBe('Không gửi được, thử lại.');
  });
});

describe('linePrefix', () => {
  it('kênh system: "Hệ thống:"; kênh map: "tên:"; không có người gửi: null', () => {
    expect(linePrefix({ channel: 'system', fromLabel: null })).toBe(text.chat.system);
    expect(linePrefix({ channel: 'map', fromLabel: 'Mây_Bạc' })).toBe('Mây_Bạc:');
    expect(linePrefix({ channel: 'map', fromLabel: null })).toBeNull();
  });

  it('tên giữ nguyên văn, kể cả ký tự giống mẫu điền hay mẫu thay thế', () => {
    expect(linePrefix({ channel: 'map', fromLabel: '{label}$&$1' })).toBe('{label}$&$1:');
    expect(linePrefix({ channel: 'map', fromLabel: '<b>x</b>' })).toBe('<b>x</b>:');
  });
});

describe('unreadBadgeText', () => {
  it('số tin, tối đa 99+', () => {
    expect(unreadBadgeText(1)).toBe('1');
    expect(unreadBadgeText(99)).toBe('99');
    expect(unreadBadgeText(100)).toBe('99+');
  });
});
