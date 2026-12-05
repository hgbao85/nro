// A-197: kế hoạch handshake resume / takeover / fresh và so sánh kế hoạch ở đoạn đồng bộ của bước 10.
import { describe, expect, it } from 'vitest';
import type { PlayerEntity, PlayerLink } from '../world';
import { evictedBy, planSession, samePlan } from './session-planner';
import type { SocketSession } from './socket-session';

const entity = (
  characterId: string,
  link: PlayerLink | null = null,
  linkdeadUntil: number | null = null,
): PlayerEntity => ({ characterId, accountId: 'acc', link, linkdeadUntil }) as unknown as PlayerEntity;
const session = (): SocketSession => ({ superseded: false }) as unknown as SocketSession;
const link = (): PlayerLink => ({}) as PlayerLink;

describe('planSession', () => {
  it('không socket, không entity → fresh', () => {
    expect(planSession({ accountId: 'acc', characterId: 'c1', nowMs: 0, current: undefined, entities: [] })).toEqual({
      kind: 'fresh',
      previous: undefined,
      evictEntities: [],
    });
  });

  it('nhân vật được chọn còn entity có socket → resume (đá socket cũ)', () => {
    const prev = session();
    const e = entity('c1', link());
    const plan = planSession({ accountId: 'acc', characterId: 'c1', nowMs: 0, current: prev, entities: [e] });
    expect(plan).toEqual({ kind: 'resume', entity: e, previous: prev });
    expect(evictedBy(plan)).toEqual([]);
  });

  it('entity không socket nhưng còn trong grace → resume; hết grace → takeover', () => {
    const e = entity('c1', null, 5_000);
    expect(
      planSession({ accountId: 'acc', characterId: 'c1', nowMs: 4_999, current: undefined, entities: [e] }).kind,
    ).toBe('resume');
    const late = planSession({ accountId: 'acc', characterId: 'c1', nowMs: 5_000, current: undefined, entities: [e] });
    expect(late).toEqual({ kind: 'takeover', previous: undefined, evictEntities: [e] });
  });

  it('nhân vật khác đang online → takeover, gỡ mọi entity của tài khoản', () => {
    const prev = session();
    const other = entity('c2', link());
    const plan = planSession({ accountId: 'acc', characterId: 'c1', nowMs: 0, current: prev, entities: [other] });
    expect(plan).toEqual({ kind: 'takeover', previous: prev, evictEntities: [other] });
    expect(evictedBy(plan)).toEqual([other]);
  });

  it('còn socket (chưa có entity) → takeover', () => {
    const prev = session();
    expect(planSession({ accountId: 'acc', characterId: 'c1', nowMs: 0, current: prev, entities: [] })).toMatchObject({
      kind: 'takeover',
      previous: prev,
    });
  });
});

describe('samePlan', () => {
  const a = entity('c1', link());
  const b = entity('c2', link());
  const p = session();
  it('cùng loại, cùng socket cũ, cùng entity/tập entity → giống', () => {
    expect(samePlan({ kind: 'resume', entity: a, previous: p }, { kind: 'resume', entity: a, previous: p })).toBe(true);
    expect(
      samePlan(
        { kind: 'takeover', previous: p, evictEntities: [a, b] },
        { kind: 'takeover', previous: p, evictEntities: [b, a] },
      ),
    ).toBe(true);
  });
  it('khác loại, khác entity, khác socket cũ hoặc khác tập gỡ → khác', () => {
    expect(samePlan({ kind: 'resume', entity: a, previous: p }, { kind: 'resume', entity: b, previous: p })).toBe(
      false,
    );
    expect(
      samePlan({ kind: 'resume', entity: a, previous: p }, { kind: 'takeover', previous: p, evictEntities: [a] }),
    ).toBe(false);
    expect(
      samePlan(
        { kind: 'takeover', previous: p, evictEntities: [a] },
        { kind: 'takeover', previous: undefined, evictEntities: [a] },
      ),
    ).toBe(false);
    expect(
      samePlan(
        { kind: 'takeover', previous: p, evictEntities: [a] },
        { kind: 'takeover', previous: p, evictEntities: [] },
      ),
    ).toBe(false);
    expect(
      samePlan(
        { kind: 'fresh', previous: undefined, evictEntities: [] },
        { kind: 'fresh', previous: undefined, evictEntities: [] },
      ),
    ).toBe(true);
  });
});
