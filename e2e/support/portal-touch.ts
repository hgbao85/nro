// Mốc theo tick server cho NT1-25 (TEST_PLAN mục 5.6.1): tick A chạm cổng và tick server gửi một frame.
// Server phát hiện cổng ở bước 2c của tick (portal-rules.ts `overlappingPortal`: hitbox chồng hộp portal, AABB nửa mở)
// rồi chuyển map ở bước 3 của CÙNG tick; người ở khu cũ nhận `entity:despawn` ở bước 4 (outbound) của tick đó, ngay
// trước `world:snapshot` của tick (ARCHITECTURE.md mục 8.2, PROTOCOL.md mục 2.7). Vì vậy:
// - tick chạm cổng = tick đầu tiên mà vị trí server của A trong `world:snapshot` của chính A chồng hộp portal (A đứng
//   trong cổng lúc còn hồi PORTAL_COOLDOWN_MS); nếu không snapshot nào chồng (trường hợp thường: chạm và chuyển trong
//   cùng tick nên tick đó không có snapshot ở map cũ) thì = tick snapshot cuối ở map cũ + 1. Với SNAPSHOT_EVERY_N_TICKS
//   > 1 thì đó là cận dưới, nên phép đo chỉ có thể lớn hơn thật, không giấu được server quyết định chậm;
// - tick server của một frame = tick của `world:snapshot` đầu tiên trang nhận sau frame đó.
// Phép chồng hộp làm lại bằng hàm AABB dùng chung của @dw/shared (`playerAabb`, `aabbOverlaps`, `aabbFromRect`) giống
// apps/server/src/modules/world/portal-rules.ts (server không export được sang e2e).
import { createRequire } from 'node:module';
import type { MapId } from '../../packages/shared/src/map/map-registry';
import { loadParsedMap } from './map-ground';
import type { SocketFrame } from './socket-frames';

const loadShared = createRequire(import.meta.url);
const aabb = loadShared(
  '../../packages/shared/src/physics/aabb',
) as typeof import('../../packages/shared/src/physics/aabb');

/** `[tick, x, y]` của self trong một frame `world:snapshot`; null nếu frame không phải snapshot hợp lệ. */
export function snapshotSelf(frame: SocketFrame): [number, number, number] | null {
  if (frame.dir !== 'received' || frame.event !== 'world:snapshot') return null;
  const s = frame.args[0];
  if (!Array.isArray(s)) return null;
  const [tick, , self] = s as unknown[];
  if (typeof tick !== 'number' || !Array.isArray(self)) return null;
  const [x, y] = self as unknown[];
  return typeof x === 'number' && typeof y === 'number' ? [tick, x, y] : null;
}

/** Hitbox người chơi ở (x, y) chồng một portal sang `targetMap` của `mapId` (như `overlappingPortal` của server). */
export function overlapsPortal(mapId: MapId, targetMap: string, x: number, y: number): boolean {
  const box = aabb.playerAabb(x, y);
  return loadParsedMap(mapId).portals.some(
    (p) => p.targetMap === targetMap && aabb.aabbOverlaps(box, aabb.aabbFromRect(p.x, p.y, p.width, p.height)),
  );
}

export interface PortalTouch {
  tick: number;
  /** `overlap`: có snapshot chồng cổng; `after-last`: tick snapshot cuối ở map cũ + 1. */
  source: 'overlap' | 'after-last';
  /** Tick snapshot cuối ở map cũ trước `map:enter`. */
  lastOldTick: number;
  /** Số snapshot của A ở map cũ trong khoảng xét. */
  snapshots: number;
}

/**
 * Tick A chạm cổng, từ log frame của A (`recordSocketFrames`, có `world:snapshot`): xét snapshot có index trong
 * [`from`, `enterIndex`) (`enterIndex` = frame `map:enter` lý do `portal`).
 */
export function portalTouchTick(
  frames: readonly SocketFrame[],
  o: { from: number; enterIndex: number; mapId: MapId; targetMap: string },
): PortalTouch {
  let last: number | null = null;
  let snapshots = 0;
  for (const f of frames) {
    if (f.index < o.from || f.index >= o.enterIndex) continue;
    const s = snapshotSelf(f);
    if (s === null) continue;
    snapshots += 1;
    last = s[0];
    if (overlapsPortal(o.mapId, o.targetMap, s[1], s[2])) {
      return { tick: s[0], source: 'overlap', lastOldTick: s[0], snapshots };
    }
  }
  if (last === null) throw new Error('log của A không có world:snapshot nào ở map cũ trước map:enter');
  return { tick: last + 1, source: 'after-last', lastOldTick: last, snapshots };
}

/** Tick server của frame thứ `index`: tick của `world:snapshot` đầu tiên trang nhận sau frame đó (null nếu chưa có). */
export function serverTickAfter(frames: readonly SocketFrame[], index: number): number | null {
  for (const f of frames) {
    if (f.index <= index) continue;
    const s = snapshotSelf(f);
    if (s !== null) return s[0];
  }
  return null;
}
