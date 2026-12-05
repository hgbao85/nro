// Ánh xạ entity → dữ liệu công khai gửi cho client (D-32, PROTOCOL.md mục 5.9, 6.1). Chỉ đúng các khoá công khai;
// không bao giờ `accountId`, `characterId`, email hay chỉ số riêng. Entity khác: toạ độ `Math.round`; chính mình: `round2`.
import { type EntitySpawn, type EntityTuple, physicsFlags, round2, type SelfTuple } from '@dw/shared';
import type { PlayerEntity } from './player-entity';

export function toEntitySpawn(e: PlayerEntity): EntitySpawn {
  const a = e.profile.appearance;
  return {
    eid: e.eid,
    kind: 'player',
    name: e.profile.name,
    race: e.profile.race,
    level: e.level,
    appearance: { gender: a.gender, hairStyle: a.hairStyle, hairColor: a.hairColor, outfitColor: a.outfitColor },
    x: Math.round(e.phys.x),
    y: Math.round(e.phys.y),
    anim: e.anim,
    flags: e.flags,
  };
}

/** `self` của `world:snapshot`: 2 chữ số thập phân, cờ chỉ gồm FACING_LEFT, GROUNDED (mục 6.1). */
export function toSelfTuple(e: PlayerEntity): SelfTuple {
  const p = e.phys;
  return [round2(p.x), round2(p.y), round2(p.vx), round2(p.vy), physicsFlags(p)];
}

export function toEntityTuple(e: PlayerEntity): EntityTuple {
  return [e.eid, Math.round(e.phys.x), Math.round(e.phys.y), e.anim, e.flags];
}
