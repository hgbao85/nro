// A-290: sổ nhân vật LINKDEAD không socket → sid của socket vừa mất; cùng các tra cứu theo socket/tài khoản/sid.
import { describe, expect, it } from 'vitest';
import { SessionRegistry } from './session-registry';
import type { SocketSession } from './socket-session';

const fakeSession = (socketId: string, sid: string, characterId: string, accountId = 'acc'): SocketSession =>
  ({ socket: { id: socketId }, sid, characterId, accountId, superseded: false }) as unknown as SocketSession;

describe('SessionRegistry', () => {
  it('rememberDetached / forgetDetached / detachedCharactersOfSid', () => {
    const r = new SessionRegistry();
    r.rememberDetached(fakeSession('s1', 'sid-a', 'c1'));
    r.rememberDetached(fakeSession('s2', 'sid-a', 'c2', 'acc-2'));
    r.rememberDetached(fakeSession('s3', 'sid-b', 'c3', 'acc-3'));
    expect([...r.detachedCharactersOfSid('sid-a')].sort()).toEqual(['c1', 'c2']);
    expect(r.detachedCharactersOfSid('sid-b')).toEqual(['c3']);
    expect(r.detachedCharactersOfSid('sid-x')).toEqual([]);
    r.forgetDetached('c1');
    r.forgetDetached('c-unknown');
    expect(r.detachedCharactersOfSid('sid-a')).toEqual(['c2']);
  });

  it('nhớ lại cùng nhân vật với sid mới thì ghi đè sid cũ', () => {
    const r = new SessionRegistry();
    r.rememberDetached(fakeSession('s1', 'sid-a', 'c1'));
    r.rememberDetached(fakeSession('s2', 'sid-b', 'c1'));
    expect(r.detachedCharactersOfSid('sid-a')).toEqual([]);
    expect(r.detachedCharactersOfSid('sid-b')).toEqual(['c1']);
  });

  it('sổ LINKDEAD độc lập với danh bạ socket', () => {
    const r = new SessionRegistry();
    const s = fakeSession('s1', 'sid-a', 'c1');
    r.add(s);
    r.rememberDetached(s);
    r.remove(s);
    expect(r.get('s1')).toBeUndefined();
    expect(r.size).toBe(0);
    expect(r.detachedCharactersOfSid('sid-a')).toEqual(['c1']);
  });

  it('currentForAccount bỏ phiên bị thay thế; forSid lọc theo sid', () => {
    const r = new SessionRegistry();
    const a = fakeSession('s1', 'sid-a', 'c1');
    const b = fakeSession('s2', 'sid-b', 'c1');
    r.add(a);
    r.add(b);
    b.superseded = true;
    expect(r.currentForAccount('acc')).toBe(a);
    expect(r.forSid('sid-b')).toEqual([b]);
  });
});
