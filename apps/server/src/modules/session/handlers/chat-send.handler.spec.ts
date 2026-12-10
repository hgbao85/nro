// PROTOCOL.md mục 5.5: handler `chat:send` trả đúng kết quả của ChatService.sendMap qua ack; không có ack thì lỗi đi
// qua `error` (≤ 1/s/mã), ok không gửi gì.
import type { AckErr, AckOk } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { GameSocket, PlayerEntity } from '../../world';
import { SocketSession } from '../socket-session';
import { createChatSendHandler } from './chat-send.handler';

function setup(results: Array<AckOk | AckErr>) {
  let now = 1_000;
  const emitted: Array<[string, unknown]> = [];
  const socket = { id: 's1', emit: (e: string, p: unknown) => emitted.push([e, p]) } as unknown as GameSocket;
  const entity = { eid: 3 } as unknown as PlayerEntity;
  const session = new SocketSession({
    socket,
    accountId: 'acc',
    sid: 'sid',
    role: 'PLAYER',
    characterId: 'chr',
    ip: '127.0.0.1',
    connectedAt: 0,
    resumed: false,
    entity,
    control: { kick: vi.fn(), reject: vi.fn() },
    nowMs: 0,
    violations: { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 },
  });
  const sendMap = vi.fn((): AckOk | AckErr => results.shift() ?? { ok: true });
  const handler = createChatSendHandler({ chat: { sendMap }, clock: { now: () => now } });
  return { handler, session, entity, sendMap, emitted, setNow: (ms: number) => (now = ms) };
}

describe('createChatSendHandler', () => {
  it('gọi sendMap với entity của phiên và text đã parse; ack nhận đúng kết quả', () => {
    const t = setup([{ ok: true }, { ok: false, code: 'CHAT_TOO_LONG' }]);
    const ack = vi.fn();
    t.handler(t.session, { channel: 'map', text: 'chào' }, ack);
    expect(t.sendMap).toHaveBeenCalledWith(t.entity, 'chào');
    expect(ack).toHaveBeenLastCalledWith({ ok: true });
    t.handler(t.session, { channel: 'map', text: 'dài' }, ack);
    expect(ack).toHaveBeenLastCalledWith({ ok: false, code: 'CHAT_TOO_LONG' });
    expect(t.emitted).toEqual([]);
  });

  it('không ack: ok không gửi gì; lỗi → `error` tối đa 1 lần/giây/mã', () => {
    const t = setup([{ ok: true }, { ok: false, code: 'CHAT_EMPTY' }, { ok: false, code: 'CHAT_EMPTY' }]);
    t.handler(t.session, { channel: 'map', text: 'chào' }, undefined);
    expect(t.emitted).toEqual([]);
    t.handler(t.session, { channel: 'map', text: ' ' }, undefined);
    t.setNow(1_500);
    t.handler(t.session, { channel: 'map', text: ' ' }, undefined);
    expect(t.emitted).toEqual([
      ['error', { code: 'CHAT_EMPTY', message: expect.any(String) as string, event: 'chat:send' }],
    ]);
  });
});
