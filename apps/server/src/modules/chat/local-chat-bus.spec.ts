// ARCHITECTURE.md mục 5: LocalChatBus phát `chat:message` qua namespace `/game` (room của khu hoặc mọi socket);
// namespace chưa gắn → không làm gì, không throw.
import type { ChatMessagePayload } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { type GameNamespace, WorldTransport } from '../world';
import { LocalChatBus } from './local-chat-bus';

const MSG: ChatMessagePayload = { channel: 'map', from: { eid: 1, name: 'Tc1' }, text: 'chào', ts: 1 };

describe('LocalChatBus', () => {
  it('toRoom → nsp.to(room).emit; toAll → nsp.emit', () => {
    const roomEmit = vi.fn();
    const nsp = { to: vi.fn(() => ({ emit: roomEmit })), emit: vi.fn() };
    const transport = new WorldTransport();
    transport.attach(nsp as unknown as GameNamespace);
    const bus = new LocalChatBus(transport);
    bus.toRoom('map:dawn_village:1', MSG);
    expect(nsp.to).toHaveBeenCalledWith('map:dawn_village:1');
    expect(roomEmit).toHaveBeenCalledWith('chat:message', MSG);
    const sys: ChatMessagePayload = { channel: 'system', text: 'bảo trì', ts: 2 };
    bus.toAll(sys);
    expect(nsp.emit).toHaveBeenCalledWith('chat:message', sys);
  });

  it('namespace chưa gắn → không throw', () => {
    const bus = new LocalChatBus(new WorldTransport());
    expect(() => bus.toRoom('map:x:1', MSG)).not.toThrow();
    expect(() => bus.toAll(MSG)).not.toThrow();
  });
});
