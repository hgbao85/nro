// Tính vào/ra tầm nhìn của một người quan sát (D-09, ARCHITECTURE.md mục 10.2). Hàm thuần trên dữ liệu của khu:
// vào tầm khi |dx| ≤ radiusX và |dy| ≤ radiusY; ra tầm khi |dx| > radiusX + hysteresis hoặc |dy| > radiusY + hysteresis,
// hoặc khi entity rời khu / không còn hiển thị (LOADING). Dùng `phys.x/y` thô (chưa làm tròn).
import type { AppConfig } from '../../infra/config/app-config';
import type { MapInstance } from './map-instance';
import type { PlayerEntity } from './player-entity';

export interface AoiRadii {
  radiusX: number;
  radiusY: number;
  hysteresis: number;
}

export interface AoiDiff {
  /** Entity vừa vào tầm, theo eid tăng dần. */
  entered: PlayerEntity[];
  /** eid vừa ra tầm (hoặc đã rời khu), theo eid tăng dần. */
  left: number[];
}

export function aoiRadiiFrom(config: Pick<AppConfig, 'AOI_RADIUS_X' | 'AOI_RADIUS_Y' | 'AOI_HYSTERESIS_PX'>): AoiRadii {
  return { radiusX: config.AOI_RADIUS_X, radiusY: config.AOI_RADIUS_Y, hysteresis: config.AOI_HYSTERESIS_PX };
}

const candidates: number[] = [];
const byEid = (a: PlayerEntity, b: PlayerEntity): number => a.eid - b.eid;
const ascending = (a: number, b: number): number => a - b;

/** Điền `out` (được xoá trước) bằng thay đổi tầm nhìn của `observer` so với `observer.view.aoi`; không sửa view. */
export function diffAoi(observer: PlayerEntity, inst: MapInstance, r: AoiRadii, out: AoiDiff): void {
  out.entered.length = 0;
  out.left.length = 0;
  const ox = observer.phys.x;
  const oy = observer.phys.y;
  const outerX = r.radiusX + r.hysteresis;
  const outerY = r.radiusY + r.hysteresis;
  const aoi = observer.view.aoi;

  for (const eid of aoi) {
    const target = inst.get(eid);
    if (
      target === undefined ||
      !inst.isVisible(target) ||
      Math.abs(target.phys.x - ox) > outerX ||
      Math.abs(target.phys.y - oy) > outerY
    ) {
      out.left.push(eid);
    }
  }

  inst.grid.query(ox - outerX, oy - outerY, ox + outerX, oy + outerY, candidates);
  for (const eid of candidates) {
    if (eid === observer.eid || aoi.has(eid)) continue;
    const target = inst.get(eid);
    if (target === undefined || !inst.isVisible(target)) continue;
    if (Math.abs(target.phys.x - ox) <= r.radiusX && Math.abs(target.phys.y - oy) <= r.radiusY) {
      out.entered.push(target);
    }
  }
  candidates.length = 0;

  if (out.entered.length > 1) out.entered.sort(byEid);
  if (out.left.length > 1) out.left.sort(ascending);
}
