// PROTOCOL.md mục 5.15, ARCHITECTURE.md mục 13.4, A-222: mỗi lý do kick → một hành động; lý do lạ → thông báo chung.
import { describe, expect, it } from 'vitest';
import { kickAction } from './kick-policy';

describe('kickAction', () => {
  it('SERVER_SHUTDOWN → tự nối lại theo backoff', () => {
    expect(kickAction('SERVER_SHUTDOWN')).toEqual({ kind: 'reconnect' });
  });

  it.each([
    ['LOGGED_IN_ELSEWHERE', 'KICKED_ELSEWHERE'],
    ['PROTOCOL_VIOLATION', 'KICKED_VIOLATION'],
    ['IDLE_TIMEOUT', 'KICKED_IDLE'],
    ['CHARACTER_DELETED', 'KICKED_CHARACTER_DELETED'],
  ] as const)('%s → Chọn nhân vật kèm %s, giữ token', (reason, notice) => {
    expect(kickAction(reason)).toEqual({
      kind: 'exit',
      exit: { kind: 'character-select', notice },
      clearToken: false,
    });
  });

  it('SESSION_REVOKED → xoá token, về Đăng nhập', () => {
    expect(kickAction('SESSION_REVOKED')).toEqual({ kind: 'exit', exit: { kind: 'logged-out' }, clearToken: true });
  });

  it('ACCOUNT_BANNED → xoá token, Đăng nhập kèm thông báo khoá', () => {
    expect(kickAction('ACCOUNT_BANNED')).toEqual({ kind: 'exit', exit: { kind: 'banned' }, clearToken: true });
  });

  it('MAINTENANCE → màn bảo trì', () => {
    expect(kickAction('MAINTENANCE')).toEqual({ kind: 'exit', exit: { kind: 'maintenance' }, clearToken: false });
  });

  it.each(['SOMETHING_NEW', ''])('lý do lạ %j → thông báo chung như PROTOCOL_VIOLATION, không nối lại', (reason) => {
    expect(kickAction(reason)).toEqual({
      kind: 'exit',
      exit: { kind: 'character-select', notice: 'KICKED_VIOLATION' },
      clearToken: false,
    });
  });
});
