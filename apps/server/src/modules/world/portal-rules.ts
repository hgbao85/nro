// Luật cổng dịch chuyển (D-38, ARCHITECTURE.md mục 8.2 bước 2c và 3). Hàm thuần.
// Chồng nhau theo AABB nửa mở: hitbox chỉ chạm cạnh portal thì chưa tính là vào cổng.
import {
  aabbOverlaps,
  type CollisionGrid,
  PLAYER_HITBOX_W,
  type PlayerPhysicsState,
  PORTAL_COOLDOWN_MS,
  playerAabb,
  round2,
} from '@dw/shared';
import type { LoadedMap, LoadedPortal } from '../map';

const HALF_W = PLAYER_HITBOX_W / 2;

/** Portal đầu tiên (theo thứ tự trong file Tiled) mà hitbox đang chồng lên. */
export function overlappingPortal(phys: PlayerPhysicsState, map: Pick<LoadedMap, 'portals'>): LoadedPortal | undefined {
  const box = playerAabb(phys.x, phys.y);
  return map.portals.find((p) => aabbOverlaps(box, p.box));
}

/**
 * Đẩy lùi ra sát ngoài portal (A-204): chọn phía theo `xStart` (x đầu tick) so với tâm portal; phía đó chồng tile rắn
 * (kể cả tường vô hình ngoài mép map) thì thử phía kia; cả hai bị chặn thì giữ `xStart`. Luôn `vx = 0`.
 */
export function pushOutOfPortal(
  phys: PlayerPhysicsState,
  p: Pick<LoadedPortal, 'box'>,
  xStart: number,
  grid: CollisionGrid,
): PlayerPhysicsState {
  const leftX = p.box.left - HALF_W;
  const rightX = p.box.right + HALF_W;
  const preferLeft = xStart <= (p.box.left + p.box.right) / 2;
  const first = preferLeft ? leftX : rightX;
  const second = preferLeft ? rightX : leftX;
  const fits = (x: number): boolean => !grid.overlapsSolid(playerAabb(x, phys.y));
  let x = xStart;
  if (fits(first)) x = first;
  else if (fits(second)) x = second;
  return { ...phys, x: round2(x), vx: 0 };
}

/** Cảnh báo cổng tối đa 1 lần mỗi PORTAL_COOLDOWN_MS (D-38). */
export function shouldNotify(lastNoticeAt: number, nowMs: number): boolean {
  return nowMs - lastNoticeAt >= PORTAL_COOLDOWN_MS;
}
