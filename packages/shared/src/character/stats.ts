// Chỉ số dẫn xuất của nhân vật (MASTER_SPEC.md Phần 6.2, DATABASE.md mục 4.2). Chỉ số gốc lấy từ race/races.ts;
// level/expToNext lấy từ config/progression.ts (D-37). GĐ1 chưa có điểm tiềm năng đã cộng hay trang bị nên chỉ số
// dẫn xuất bằng chỉ số gốc của tộc; công thức cộng điểm (hpPoints…) và tốc độ hồi HP/KI thêm ở GĐ2.
import { progressionForExp } from '../config/progression';
import type { PlayerStatsPayload, Race } from '../protocol/payloads';
import { RACES } from '../race/races';

export interface DerivedStats {
  hpMax: number;
  kiMax: number;
  atk: number;
  def: number;
  critBp: number; // basis point: 300 = 3 %
  dodgeBp: number;
}

export function deriveStats(race: Race): DerivedStats {
  const b = RACES[race].baseStats;
  return { hpMax: b.hp, kiMax: b.ki, atk: b.atk, def: b.def, critBp: b.critBp, dodgeBp: b.dodgeBp };
}

/** HP/KI khởi đầu khi tạo nhân vật: đầy (server cấp, D-15). */
export function starterVitals(race: Race): { hp: number; ki: number } {
  const s = deriveStats(race);
  return { hp: s.hpMax, ki: s.kiMax };
}

/** Kẹp HP/KI hiện tại về số nguyên trong [0, max] (ví dụ công cụ dev D-16). */
export function clampVital(value: number, max: number): number {
  if (!Number.isFinite(value)) return value > 0 ? max : 0;
  return Math.min(max, Math.max(0, Math.trunc(value)));
}

export interface PlayerStatsSource {
  race: Race;
  hp: number;
  ki: number;
  exp: bigint;
  power: bigint;
  potential: bigint;
  gold: bigint;
}

/** Dựng payload `player:stats` (PROTOCOL.md mục 5.13): BigInt gửi dạng chuỗi, level/expToNext suy ra từ exp. */
export function toPlayerStatsPayload(src: PlayerStatsSource): PlayerStatsPayload {
  const { hpMax, kiMax } = deriveStats(src.race);
  const { level, expToNext } = progressionForExp(src.exp);
  return {
    hp: clampVital(src.hp, hpMax),
    hpMax,
    ki: clampVital(src.ki, kiMax),
    kiMax,
    exp: src.exp.toString(),
    expToNext: expToNext.toString(),
    level,
    power: src.power.toString(),
    potential: src.potential.toString(),
    gold: src.gold.toString(),
  };
}
