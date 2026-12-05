// Chụp entity thành dữ liệu gửi đi: bản lưu DB (cột do RAM sở hữu, DATABASE.md mục 11.4; không bao giờ gold/gems,
// D-34) và payload `player:stats` (PROTOCOL.md mục 5.13). Hàm thuần, gọi được trong tick (chỉ cấp phát object nhỏ).
import { type PlayerStatsPayload, round2, toPlayerStatsPayload } from '@dw/shared';
import { type CharacterRuntimeSnapshot, toDbFacing } from '../character';
import type { PlayerEntity } from './player-entity';

/** Thời gian chơi tích luỹ (giây) tại mốc đơn điệu `nowMs`. */
export function playTimeSecAt(e: PlayerEntity, nowMs: number): number {
  return e.playTimeBaseSec + Math.max(0, Math.floor((nowMs - e.playStartedAt) / 1000));
}

export function toRuntimeSnapshot(e: PlayerEntity, nowMs: number): CharacterRuntimeSnapshot {
  return {
    characterId: e.characterId,
    mapId: e.instance.mapId,
    posX: round2(e.phys.x),
    posY: round2(e.phys.y),
    facing: toDbFacing(e.phys.facingLeft),
    hp: e.hp,
    ki: e.ki,
    level: e.level,
    exp: e.exp,
    power: e.power,
    potential: e.potential,
    hpPoints: e.points.hp,
    kiPoints: e.points.ki,
    atkPoints: e.points.atk,
    defPoints: e.points.def,
    playTimeSec: playTimeSecAt(e, nowMs),
  };
}

export function toStatsPayload(e: PlayerEntity): PlayerStatsPayload {
  return toPlayerStatsPayload({
    race: e.profile.race,
    hp: e.hp,
    ki: e.ki,
    exp: e.exp,
    power: e.power,
    potential: e.potential,
    gold: e.gold,
  });
}
