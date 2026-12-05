// Dữ liệu nhân vật khi vào game và khi lưu trạng thái RAM (DATABASE.md mục 11.4; ARCHITECTURE.md mục 8.5, 12).
// - `CHARACTER_PLAY_SELECT`: cột handshake cần để dựng entity (một query cùng tài khoản, PROTOCOL.md mục 2.2 bước 5–7).
// - `CharacterRuntimeSnapshot`: bản chụp bất biến các cột do RAM sở hữu; KHÔNG BAO GIỜ có gold/gems (D-34).
// - Hướng mặt: DB dùng enum Prisma `LEFT | RIGHT`, dây và world dùng `'left' | 'right'` của `@dw/shared`.
import type { Facing, PlayerStatsSource } from '@dw/shared';
import type { AccountRole, AccountStatus, Character, Facing as DbFacing, Prisma } from '@prisma/client';

export const CHARACTER_PLAY_SELECT = {
  id: true,
  accountId: true,
  name: true,
  race: true,
  appearance: true,
  level: true,
  exp: true,
  power: true,
  potential: true,
  gold: true,
  hp: true,
  ki: true,
  hpPoints: true,
  kiPoints: true,
  atkPoints: true,
  defPoints: true,
  mapId: true,
  posX: true,
  posY: true,
  facing: true,
  playTimeSec: true,
} as const satisfies Prisma.CharacterSelect;

export type CharacterPlayRow = Pick<Character, keyof typeof CHARACTER_PLAY_SELECT>;

export interface CharacterRuntimeSnapshot {
  characterId: string;
  mapId: string;
  posX: number;
  posY: number;
  facing: DbFacing;
  hp: number;
  ki: number;
  level: number;
  exp: bigint;
  power: bigint;
  potential: bigint;
  hpPoints: number;
  kiPoints: number;
  atkPoints: number;
  defPoints: number;
  playTimeSec: number;
}

/** Kết quả `loadForPlay`: `account` null = tài khoản không tồn tại; `character` null = không có/không thuộc/đã xoá. */
export interface PlayLoad {
  account: { status: AccountStatus; role: AccountRole } | null;
  character: CharacterPlayRow | null;
}

/** Giá trị cho `applyOfflineVitals`: HP/KI/EXP mới và cấp suy ra từ EXP (D-37). */
export interface OfflineVitals {
  hp: number;
  ki: number;
  exp: bigint;
  level: number;
}

export type OfflineVitalsInput = { race: PlayerStatsSource['race']; hp: number; ki: number; exp: bigint };

export function toWireFacing(db: DbFacing): Facing {
  return db === 'LEFT' ? 'left' : 'right';
}

export function toDbFacing(facingLeft: boolean): DbFacing {
  return facingLeft ? 'LEFT' : 'RIGHT';
}
