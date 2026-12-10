// D-30, A-290: SessionRevoked kick socket đang mở của sid và gỡ ngay entity LINKDEAD không socket mà socket cuối thuộc
// sid đó; entity đã được gắn socket mới thì không đụng. CharacterDeleted/AccountBanned: kick hoặc gỡ entity không socket.
import { describe, expect, it, vi } from 'vitest';
import { DomainEventBus } from '../../common/events';
import type { PlayerEntity, PlayerLink, WorldService } from '../world';
import { SessionEventsListener } from './session-events.listener';
import type { SessionLifecycle } from './session-lifecycle.service';
import { SessionRegistry } from './session-registry';
import type { SocketSession } from './socket-session';

const fakeSession = (socketId: string, sid: string, characterId: string, accountId = 'acc'): SocketSession =>
  ({ socket: { id: socketId }, sid, characterId, accountId, superseded: false }) as unknown as SocketSession;

const fakeEntity = (characterId: string, link: PlayerLink | null, accountId = 'acc'): PlayerEntity =>
  ({ characterId, accountId, link }) as unknown as PlayerEntity;

function setup(entities: PlayerEntity[]) {
  const events = new DomainEventBus();
  const registry = new SessionRegistry();
  const lifecycle = { kick: vi.fn() };
  const world = {
    findByCharacter: (id: string) => entities.find((e) => e.characterId === id),
    findByAccount: (id: string) => entities.filter((e) => e.accountId === id),
    leave: vi.fn(),
  };
  const listener = new SessionEventsListener(
    events,
    registry,
    lifecycle as unknown as SessionLifecycle,
    world as unknown as WorldService,
  );
  listener.onModuleInit();
  return { events, registry, lifecycle, world, listener };
}

describe('SessionEventsListener — SessionRevoked', () => {
  it('kick SESSION_REVOKED socket đang mở của sid; entity LINKDEAD không socket của sid → leave revoked', () => {
    const detached = fakeEntity('c-dead', null);
    const t = setup([detached]);
    const live = fakeSession('s-live', 'sid-1', 'c-live', 'acc-2');
    t.registry.add(live);
    t.registry.rememberDetached(fakeSession('s-old', 'sid-1', 'c-dead'));
    t.events.publish({ type: 'SessionRevoked', sids: ['sid-1'], reason: 'LOGOUT' });
    expect(t.lifecycle.kick).toHaveBeenCalledExactlyOnceWith(live, 'SESSION_REVOKED');
    expect(t.world.leave).toHaveBeenCalledExactlyOnceWith(detached, 'revoked');
  });

  it('entity đã được gắn socket mới (link khác null) → không đụng', () => {
    const reattached = fakeEntity('c1', {} as PlayerLink);
    const t = setup([reattached]);
    t.registry.rememberDetached(fakeSession('s-old', 'sid-1', 'c1'));
    t.events.publish({ type: 'SessionRevoked', sids: ['sid-1'], reason: 'LOGOUT' });
    expect(t.world.leave).not.toHaveBeenCalled();
  });

  it('sid khác hoặc entity đã bị gỡ → không đụng', () => {
    const detached = fakeEntity('c1', null);
    const t = setup([detached]);
    t.registry.rememberDetached(fakeSession('s-old', 'sid-1', 'c1'));
    t.registry.rememberDetached(fakeSession('s-x', 'sid-2', 'c-gone'));
    t.events.publish({ type: 'SessionRevoked', sids: ['sid-9'], reason: 'LOGOUT' });
    t.events.publish({ type: 'SessionRevoked', sids: ['sid-2'], reason: 'LOGOUT' });
    expect(t.world.leave).not.toHaveBeenCalled();
    expect(t.lifecycle.kick).not.toHaveBeenCalled();
  });
});

describe('SessionEventsListener — CharacterDeleted, AccountBanned, huỷ đăng ký', () => {
  it('CharacterDeleted: có socket → kick CHARACTER_DELETED; không socket → leave deleted', () => {
    const kick = vi.fn();
    const withLink = fakeEntity('c1', { kick } as unknown as PlayerLink);
    const without = fakeEntity('c2', null);
    const t = setup([withLink, without]);
    t.events.publish({ type: 'CharacterDeleted', accountId: 'acc', characterId: 'c1' });
    t.events.publish({ type: 'CharacterDeleted', accountId: 'acc', characterId: 'c2' });
    expect(kick).toHaveBeenCalledWith('CHARACTER_DELETED');
    expect(t.world.leave).toHaveBeenCalledExactlyOnceWith(without, 'deleted');
  });

  it('AccountBanned: phiên hiện hành kick ACCOUNT_BANNED; entity không socket của tài khoản → leave kicked', () => {
    const without = fakeEntity('c2', null);
    const t = setup([without]);
    const current = fakeSession('s1', 'sid-1', 'c1');
    t.registry.add(current);
    t.events.publish({ type: 'AccountBanned', accountId: 'acc' });
    expect(t.lifecycle.kick).toHaveBeenCalledWith(current, 'ACCOUNT_BANNED');
    expect(t.world.leave).toHaveBeenCalledWith(without, 'kicked');
  });

  it('onModuleDestroy huỷ mọi đăng ký', () => {
    const t = setup([]);
    t.listener.onModuleDestroy();
    expect(t.events.listenerCount('SessionRevoked')).toBe(0);
    expect(t.events.listenerCount('CharacterDeleted')).toBe(0);
    expect(t.events.listenerCount('AccountBanned')).toBe(0);
  });
});
