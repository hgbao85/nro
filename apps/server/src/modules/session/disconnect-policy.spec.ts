import type { DisconnectReason } from 'socket.io';
import { describe, expect, it } from 'vitest';
import { disconnectAction, LEAVE_REASONS } from './disconnect-policy';

/** Đủ 9 giá trị `DisconnectReason` của socket.io 4.8 (kiểu `Record` bắt buộc liệt kê hết). */
const ALL_REASONS: Record<DisconnectReason, true> = {
  'client namespace disconnect': true,
  'transport close': true,
  'transport error': true,
  'ping timeout': true,
  'parse error': true,
  'server namespace disconnect': true,
  'server shutting down': true,
  'forced close': true,
  'forced server close': true,
};

describe('disconnectAction (D-26, A-285)', () => {
  it('chỉ `client namespace disconnect` lưu + gỡ ngay', () => {
    expect(disconnectAction('client namespace disconnect')).toBe('leave');
    expect([...LEAVE_REASONS]).toEqual(['client namespace disconnect']);
  });

  it('8 lý do còn lại → linkdead', () => {
    const others = (Object.keys(ALL_REASONS) as DisconnectReason[]).filter((r) => r !== 'client namespace disconnect');
    expect(others).toHaveLength(8);
    for (const r of others) expect(disconnectAction(r), r).toBe('linkdead');
  });
});
