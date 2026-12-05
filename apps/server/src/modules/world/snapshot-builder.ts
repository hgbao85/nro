// Dựng `world:snapshot` cho một người quan sát (PROTOCOL.md mục 6.4): entity trong `view.aoi` chỉ được gửi khi
// (round(x), round(y), anim, flags) khác lần gửi gần nhất cho chính người này, hoặc đã SNAPSHOT_KEYFRAME_TICKS tick
// chưa gửi lại (keyframe ≥ 1 lần/giây). Gọi hàm này nghĩa là snapshot sẽ được gửi: `lastSent` được cập nhật ngay.
import { type EntityTuple, SNAPSHOT_KEYFRAME_TICKS, type WorldSnapshot } from '@dw/shared';
import type { ClientView } from './client-view';
import { toSelfTuple } from './entity-public';
import type { MapInstance } from './map-instance';
import type { PlayerEntity } from './player-entity';

export function buildSnapshot(view: ClientView, me: PlayerEntity, inst: MapInstance, tick: number): WorldSnapshot {
  const entities: EntityTuple[] = [];
  for (const eid of view.aoi) {
    if (eid === me.eid) continue;
    const e = inst.get(eid);
    const last = view.lastSent.get(eid);
    if (e === undefined || last === undefined) continue;
    const x = Math.round(e.phys.x);
    const y = Math.round(e.phys.y);
    const changed = x !== last.x || y !== last.y || e.anim !== last.anim || e.flags !== last.flags;
    if (changed || tick - last.tick >= SNAPSHOT_KEYFRAME_TICKS) {
      entities.push([eid, x, y, e.anim, e.flags]);
      last.x = x;
      last.y = y;
      last.anim = e.anim;
      last.flags = e.flags;
      last.tick = tick;
    }
  }
  return [tick, me.input.lastProcessedSeq, toSelfTuple(me), entities];
}
