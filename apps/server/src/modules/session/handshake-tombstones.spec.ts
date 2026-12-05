// A-272: dấu thu hồi/khoá/xoá cho lần kiểm lại ở đoạn đồng bộ của bước 10. Domain event tới trong lúc handshake chờ
// DB/Redis phải làm handshake bị từ chối đúng mã, kể cả khi PendingRevocations đã bỏ sid (Redis ghi xong).
import { describe, expect, it } from 'vitest';
import { DomainEventBus } from '../../common/events';
import { PendingRevocations } from '../auth';
import { ExpiringKeys, HandshakeTombstones } from './handshake-tombstones';
import { HANDSHAKE_DEADLINE_MS, HANDSHAKE_TOMBSTONE_MS } from './session.constants';

const TARGET = { sid: 'sid-1', accountId: 'acc-1', characterId: 'chr-1' };

function setup() {
  let now = 1_000;
  const events = new DomainEventBus();
  const pending = new PendingRevocations();
  const tombstones = new HandshakeTombstones(events, pending, { now: () => now });
  tombstones.onModuleInit();
  return {
    events,
    pending,
    tombstones,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('HandshakeTombstones', () => {
  it('giữ dấu lâu hơn hạn tổng handshake', () => {
    expect(HANDSHAKE_TOMBSTONE_MS).toBeGreaterThan(HANDSHAKE_DEADLINE_MS);
  });

  it('không có event → null', () => {
    expect(setup().tombstones.rejection(TARGET)).toBeNull();
  });

  it('SessionRevoked đã ghi Redis xong (PendingRevocations rỗng) → AUTH_INVALID tới hết HANDSHAKE_TOMBSTONE_MS', () => {
    const t = setup();
    t.events.publish({ type: 'SessionRevoked', sids: ['other', TARGET.sid], reason: 'LOGOUT' });
    expect(t.pending.size).toBe(0);
    t.advance(HANDSHAKE_TOMBSTONE_MS - 1);
    expect(t.tombstones.rejection(TARGET)).toBe('AUTH_INVALID');
    t.advance(1);
    expect(t.tombstones.rejection(TARGET)).toBeNull();
  });

  it('sid còn trong PendingRevocations → AUTH_INVALID', () => {
    const t = setup();
    t.pending.add(TARGET.sid, Date.now() + 60_000);
    expect(t.tombstones.rejection(TARGET)).toBe('AUTH_INVALID');
  });

  it('AccountBanned → ACCOUNT_BANNED; CharacterDeleted → CHARACTER_NOT_FOUND; sid khác/nhân vật khác không bị ảnh hưởng', () => {
    const t = setup();
    t.events.publish({ type: 'CharacterDeleted', accountId: TARGET.accountId, characterId: TARGET.characterId });
    expect(t.tombstones.rejection(TARGET)).toBe('CHARACTER_NOT_FOUND');
    expect(t.tombstones.rejection({ ...TARGET, characterId: 'chr-2' })).toBeNull();
    t.events.publish({ type: 'AccountBanned', accountId: TARGET.accountId });
    expect(t.tombstones.rejection(TARGET)).toBe('ACCOUNT_BANNED');
    t.events.publish({ type: 'SessionRevoked', sids: [TARGET.sid], reason: 'PASSWORD_RESET' });
    expect(t.tombstones.rejection(TARGET)).toBe('AUTH_INVALID'); // thứ tự như bước 4 → 5 → 7
    expect(t.tombstones.rejection({ sid: 'x', accountId: 'y', characterId: 'z' })).toBeNull();
  });

  it('onModuleDestroy huỷ đăng ký', () => {
    const t = setup();
    t.tombstones.onModuleDestroy();
    expect(t.events.listenerCount('SessionRevoked')).toBe(0);
    expect(t.events.listenerCount('CharacterDeleted')).toBe(0);
    expect(t.events.listenerCount('AccountBanned')).toBe(0);
  });
});

describe('ExpiringKeys', () => {
  it('bỏ mục quá hạn khi đọc và khi thêm mục mới; thêm lại thì gia hạn', () => {
    const keys = new ExpiringKeys(100);
    keys.add('a', 0);
    keys.add('b', 50);
    expect(keys.has('a', 99)).toBe(true);
    keys.add('c', 120); // 'a' hết hạn ở 100 → bị dọn
    expect(keys.size).toBe(2);
    expect(keys.has('b', 150)).toBe(false);
    expect(keys.size).toBe(1);
    keys.add('c', 200);
    expect(keys.has('c', 299)).toBe(true);
  });
});
