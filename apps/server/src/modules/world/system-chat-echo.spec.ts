import type { SystemNoticeKind } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { systemChatEcho } from './system-chat-echo';

describe('systemChatEcho (PROTOCOL.md mục 5.14, A-294)', () => {
  it('maintenance → chat:message kênh system cùng nội dung, không có from', () => {
    const echo = systemChatEcho({ kind: 'maintenance', text: 'Bảo trì lúc 22:00', ttlMs: 8_000 }, 1_700_000_000_000);
    expect(echo).toEqual({ channel: 'system', text: 'Bảo trì lúc 22:00', ts: 1_700_000_000_000 });
    expect(echo).not.toHaveProperty('from');
  });

  it.each<SystemNoticeKind>(['info', 'warning', 'event'])('%s → null (không chép vào khung chat)', (kind) => {
    expect(systemChatEcho({ kind, text: 'x' }, 1)).toBeNull();
  });
});
