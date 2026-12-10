// Chuỗi M4 (C9): mọi mã thông báo chat, mọi lý do của `kicked-dialog` và mọi chế độ điều khiển đều có chữ; `vi` trải
// đủ các nhóm của vi-social; chỗ điền `{x}` đúng tên mà features dùng; mọi chuỗi ở dạng NFC.
import { describe, expect, it } from 'vitest';
import type { ChatNoticeCode } from '../state/chat-store';
import type { KickedDialogReason } from '../state/hud-store';
import type { ControlMode } from '../state/settings-schema';
import { format } from './format';
import { vi } from './vi';
import { viSocial } from './vi-social';

// Bản ghi đủ khoá: thiếu một mã thì typecheck báo lỗi.
const NOTICE_TEXT: Readonly<Record<ChatNoticeCode, string>> = vi.chat.notice;
const KICKED_TEXT: Readonly<Record<KickedDialogReason, string>> = {
  KICKED_ELSEWHERE: vi.notice.KICKED_ELSEWHERE,
  KICKED_VIOLATION: vi.notice.KICKED_VIOLATION,
  KICKED_IDLE: vi.notice.KICKED_IDLE,
};
const CONTROL_MODE_TEXT: Readonly<Record<ControlMode, string>> = vi.settings.controlModes;

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(strings);
}

describe('vi-social', () => {
  it('vi trải đủ các nhóm chat, settings, reconnect, kicked', () => {
    expect(vi.chat).toBe(viSocial.chat);
    expect(vi.settings).toBe(viSocial.settings);
    expect(vi.reconnect).toBe(viSocial.reconnect);
    expect(vi.kicked).toBe(viSocial.kicked);
  });

  it.each([
    ['ChatNoticeCode', NOTICE_TEXT, 5],
    ['KickedDialogReason', KICKED_TEXT, 3],
    ['ControlMode', CONTROL_MODE_TEXT, 3],
  ] as const)('%s: mỗi giá trị có chữ không rỗng', (_name, table, count) => {
    const values = Object.values(table);
    expect(values).toHaveLength(count);
    for (const text of values) expect(text.trim().length).toBeGreaterThan(0);
  });

  it('chỗ điền khớp tên tham số mà UI truyền vào', () => {
    expect(format(vi.chat.unread, { n: 3 })).toBe('3 tin mới');
    expect(format(vi.chat.counter, { n: 12, max: 200 })).toBe('12/200');
    expect(format(vi.chat.from, { label: 'Lam_Phong' })).toBe('Lam_Phong:');
    expect(format(vi.chat.notice.RATE_LIMITED, { s: 4 })).toContain('4 giây');
    expect(format(vi.chat.notice.CHAT_TOO_LONG, { max: 200 })).toContain('200');
    expect(format(vi.settings.volumeValue, { v: 75 })).toBe('75%');
    expect(format(vi.reconnect.attempt, { n: 2 })).toBe('Lần thử 2');
  });

  it('khoá M4 của vi-game: nút và mục menu Cài đặt, khung lỗi closed', () => {
    expect(vi.hud.settingsButton).toBe('Cài đặt (O)');
    expect(vi.hud.settingsMenuItem).toBe('Cài đặt');
    expect(vi.game.connectionClosed.length).toBeGreaterThan(0);
  });

  it('mọi chuỗi ở dạng NFC, không rỗng', () => {
    const all = [...strings(viSocial), vi.hud.settingsButton, vi.hud.settingsMenuItem, vi.game.connectionClosed];
    for (const text of all) {
      expect(text).toBe(text.normalize('NFC'));
      expect(text.length).toBeGreaterThan(0);
    }
  });
});
