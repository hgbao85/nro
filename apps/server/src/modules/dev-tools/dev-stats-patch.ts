// Giá trị mới của công cụ dev `POST /api/dev/characters/:id/stats` (D-16): HP/KI kẹp về [0, max] theo tộc, EXP là
// BigInt ≥ 0, cấp luôn suy ra từ EXP theo `config/progression.ts` (D-37). Trường không gửi thì giữ giá trị hiện tại.
import { clampVital, type DevSetStatsRequest, deriveStats, levelForExp, type Race } from '@dw/shared';

export interface CurrentVitals {
  race: Race;
  hp: number;
  ki: number;
  exp: bigint;
}

export interface ComputedVitals {
  hp: number;
  ki: number;
  exp: bigint;
  level: number;
}

export function computeVitals(current: CurrentVitals, req: DevSetStatsRequest): ComputedVitals {
  const { hpMax, kiMax } = deriveStats(current.race);
  const hp = req.hp === undefined ? current.hp : clampVital(req.hp, hpMax);
  const ki = req.ki === undefined ? current.ki : clampVital(req.ki, kiMax);
  const exp = req.exp === undefined ? current.exp : BigInt(req.exp);
  return { hp, ki, exp, level: levelForExp(exp) };
}
