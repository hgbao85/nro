import { describe, expect, it, vi } from 'vitest';
import { DomainEventBus } from './domain-event-bus';

const SID = '6f1c0000-0000-4000-8000-000000000001';

describe('DomainEventBus', () => {
  it('chỉ gọi handler đúng loại event, theo thứ tự đăng ký', () => {
    const bus = new DomainEventBus();
    const calls: string[] = [];
    bus.subscribe('SessionRevoked', (e) => calls.push(`a:${e.reason}:${e.sids.join(',')}`));
    bus.subscribe('SessionRevoked', (e) => calls.push(`b:${e.reason}`));
    bus.subscribe('AccountBanned', (e) => calls.push(`ban:${e.accountId}`));
    bus.publish({ type: 'SessionRevoked', sids: [SID], reason: 'LOGOUT' });
    expect(calls).toEqual([`a:LOGOUT:${SID}`, 'b:LOGOUT']);
    bus.publish({ type: 'CharacterDeleted', accountId: 'x', characterId: 'y' });
    expect(calls).toHaveLength(2);
  });

  it('huỷ đăng ký; gọi huỷ hai lần không lỗi', () => {
    const bus = new DomainEventBus();
    const handler = vi.fn();
    const off = bus.subscribe('AccountBanned', handler);
    expect(bus.listenerCount('AccountBanned')).toBe(1);
    off();
    off();
    bus.publish({ type: 'AccountBanned', accountId: 'acc' });
    expect(handler).not.toHaveBeenCalled();
    expect(bus.listenerCount('AccountBanned')).toBe(0);
  });

  it('handler ném lỗi hoặc reject không chặn handler khác và không lan ra nơi phát', async () => {
    const bus = new DomainEventBus();
    const after = vi.fn();
    bus.subscribe('SessionRevoked', () => {
      throw new Error('boom');
    });
    bus.subscribe('SessionRevoked', () => Promise.reject(new Error('async boom')) as unknown as void);
    bus.subscribe('SessionRevoked', after);
    expect(() => bus.publish({ type: 'SessionRevoked', sids: [SID], reason: 'TOKEN_REUSE' })).not.toThrow();
    await Promise.resolve();
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('handler huỷ đăng ký chính nó trong lúc phát không làm sót handler sau', () => {
    const bus = new DomainEventBus();
    const second = vi.fn();
    const off = bus.subscribe('AccountBanned', () => off());
    bus.subscribe('AccountBanned', second);
    bus.publish({ type: 'AccountBanned', accountId: 'acc' });
    expect(second).toHaveBeenCalledTimes(1);
  });
});
