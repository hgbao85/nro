// Đo NT1-25 (TEST_PLAN mục 5.6.1): từ tick server lúc A chạm cổng (support/portal-touch.ts) tới lúc trang B nhận
// `entity:despawn` của A. Mốc đầu đổi sang performance.now() của trang B bằng ước lượng tick server của chính trang B
// (support/tick-clock.ts); mốc cuối lấy từ log frame trong trang B (support/page-socket-log.ts), cùng đồng hồ đó.
// Kèm hai số tham khảo: cách đo cũ (mốc đầu = lúc trang A nhận `map:enter`, Date.now() của hai trang; luôn gần 0 vì
// server gửi `map:enter` và despawn trong cùng tick) và số tick server từ lúc chạm tới lúc gỡ (không phụ thuộc đồng hồ).
import type { Page, TestInfo } from '@playwright/test';
import type { MapId } from '../../packages/shared/src/map/map-registry';
import type { MachineLoad } from './machine-load';
import { readPageSocketOrder } from './page-socket-log';
import { portalTouchTick, serverTickAfter, type PortalTouch } from './portal-touch';
import { recordPerf } from './sla';
import { despawnEids, payloadOf, type SocketFrame } from './socket-frames';
import { pageTimeOfTick, type PageTimeOfTick, type TickClockRecord } from './tick-clock';

export interface PortalDespawnInput {
  pageA: Page;
  pageB: Page;
  /** Log frame (`recordSocketFrames`, có `world:snapshot`) của A và B. */
  framesA: readonly SocketFrame[];
  framesB: readonly SocketFrame[];
  /** Index frame của A lúc bắt đầu đi; frame `map:enter` (portal) của A; frame despawn của A ở B. */
  fromA: number;
  enter: SocketFrame;
  despawn: SocketFrame;
  eid: number;
  clockB: readonly TickClockRecord[];
  mapId: MapId;
  targetMap: string;
}

export interface PortalDespawn {
  /** Số đo NT1-25: lúc B nhận despawn − mốc tick A chạm cổng, đồng hồ trang B (ms). */
  despawnMs: number;
  touch: PortalTouch;
  touchInB: PageTimeOfTick | null;
  despawnInB: number | null;
  /** Tick server lúc gửi despawn cho B (snapshot đầu tiên B nhận sau despawn). */
  despawnTick: number | null;
  lagTicks: number | null;
  /** Cách đo cũ, chỉ tham khảo. */
  fromEnterMs: number;
}

const round1 = (v: number): number | null => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

export async function measurePortalDespawn(i: PortalDespawnInput): Promise<PortalDespawn> {
  const touch = portalTouchTick(i.framesA, {
    from: i.fromA,
    enterIndex: i.enter.index,
    mapId: i.mapId,
    targetMap: i.targetMap,
  });
  const despawnTick = serverTickAfter(i.framesB, i.despawn.index);
  const touchInB = pageTimeOfTick(i.clockB, touch.tick);
  const isDespawn = (f: SocketFrame): boolean =>
    f.dir === 'received' && f.event === 'entity:despawn' && despawnEids(f).includes(i.eid);
  const despawnInB = (await readPageSocketOrder(i.pageB, 'page')).find(isDespawn)?.at ?? null;
  const enterInA = (await readPageSocketOrder(i.pageA, 'wall')).find(
    (f) => f.dir === 'received' && f.event === 'map:enter' && payloadOf(f).reason === 'portal',
  );
  const despawnWallB = (await readPageSocketOrder(i.pageB, 'wall')).find(isDespawn);
  return {
    despawnMs: (despawnInB ?? Number.NaN) - (touchInB?.at ?? Number.NaN),
    touch,
    touchInB,
    despawnInB,
    despawnTick,
    lagTicks: despawnTick === null ? null : despawnTick - touch.tick,
    fromEnterMs: (despawnWallB?.at ?? Number.NaN) - (enterInA?.at ?? Number.NaN),
  };
}

/** Hai số tham khảo (không ngưỡng) vào bảng số đo, và cách đo cũ vào annotation của test. */
export async function recordPortalReference(testInfo: TestInfo, m: PortalDespawn, load: MachineLoad): Promise<void> {
  const old = round1(m.fromEnterMs);
  testInfo.annotations.push({ type: 'NT1-25 cách đo cũ (từ map:enter ở trang A)', description: `${old ?? '—'} ms` });
  await recordPerf(testInfo, {
    name: 'NT1-25 tham khảo: cách đo cũ (từ map:enter ở trang A)',
    value: old,
    unit: 'ms',
    load,
  });
  await recordPerf(testInfo, {
    name: 'NT1-25 tham khảo: tick gỡ A − tick A chạm cổng',
    value: m.lagTicks,
    unit: 'tick',
    load,
    note: 'đếm theo tick server, không phụ thuộc đồng hồ trang',
  });
}
