// WorldFeed (C5.4, A-234, D-54): đường áp dụng snapshot duy nhất — thứ tự gọi và cùng một `now` cho đồng hồ vẽ và số
// đo; snapshot giữ lại trước khi dựng map cũng được ghi nhận (chỉ khác `buffered`); welcome và map:enter bỏ neo.
import type { EntitySpawnPayload, WorldSnapshot } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { WorldFeed } from './world-feed';

const snap = (tick: number): WorldSnapshot => [tick, 0, [400, 512, 0, 0, 2], [[9, 700 + tick, 512, 0, 2]]];
const SPAWN: EntitySpawnPayload = { tick: 1, entities: [] };

function setup() {
  const log: string[] = [];
  let clock = 1_000;
  const feed = new WorldFeed({
    prediction: { reconcile: (s) => void log.push(`reconcile:${s[0]}`) },
    remote: {
      clear: () => void log.push('clear'),
      spawn: (p) => void log.push(`spawn:${p.tick}`),
      despawn: () => void log.push('despawn'),
      update: () => void log.push('update'),
      applySnapshot: (tick) => void log.push(`remote:${tick}`),
    },
    transition: { onSnapshot: () => void log.push('transition') },
    clock: {
      noteSnapshot: (tick, now) => void log.push(`note:${tick}@${now}`),
      resetRender: () => void log.push('resetRender'),
    },
    now: () => {
      clock += 7; // mỗi lần đọc một giá trị mới: đọc `now()` hơn một lần cho một snapshot thì lộ ra
      return clock;
    },
    selfUpdate: () => false,
    onSnapshotApplied: (tick, buffered, now) => void log.push(`applied:${tick}:${String(buffered)}@${now}`),
  });
  return { feed, log };
}

describe('WorldFeed', () => {
  it('áp dụng snapshot: reconcile → remote → noteSnapshot → onSnapshotApplied → transition, cùng một `now`', () => {
    const { feed, log } = setup();
    feed.onMapBuilt();
    feed.snapshot(snap(5));
    expect(log).toEqual(['reconcile:5', 'remote:5', 'note:5@1007', 'applied:5:false@1007', 'transition']);
    expect(feed.latestSnapshotTick).toBe(5);
  });

  it('snapshot cũ hoặc trùng tick bị bỏ: không ghi nhận, không đo', () => {
    const { feed, log } = setup();
    feed.onMapBuilt();
    feed.snapshot(snap(5));
    log.length = 0;
    feed.snapshot(snap(5));
    feed.snapshot(snap(4));
    expect(log).toEqual([]);
  });

  it('trước khi dựng map: giữ snapshot mới nhất và event entity; dựng xong thì áp dụng và ghi nhận (buffered)', () => {
    const { feed, log } = setup();
    feed.spawn(SPAWN);
    feed.snapshot(snap(3));
    feed.snapshot(snap(4));
    expect(log).toEqual([]);
    feed.onMapBuilt();
    expect(log).toEqual(['spawn:1', 'reconcile:4', 'remote:4', 'note:4@1007', 'applied:4:true@1007', 'transition']);
    log.length = 0;
    feed.snapshot(snap(5));
    expect(log).toContain('applied:5:false@1014');
  });

  it('welcome và map:enter bỏ neo đồng hồ vẽ; sau welcome tick đếm lại và vẫn được ghi nhận', () => {
    const { feed, log } = setup();
    feed.onMapBuilt();
    feed.snapshot(snap(50));
    log.length = 0;
    feed.onMapEnter();
    expect(log).toEqual(['clear', 'resetRender']);
    expect(feed.mapBuilt).toBe(false);
    feed.onMapBuilt();
    feed.onWelcome();
    expect(log).toEqual(['clear', 'resetRender', 'clear', 'resetRender']);
    log.length = 0;
    feed.snapshot(snap(2));
    expect(log).toEqual(['reconcile:2', 'remote:2', 'note:2@1014', 'applied:2:false@1014', 'transition']);
  });
});
