// Dữ liệu tạo nhân vật cấp 1 (DATABASE.md mục 4.2, 11.3; D-15, D-40). Dùng chung cho `POST /api/characters` và seed
// bot (`prisma/seed-bots.ts`). Server tự cấp chỉ số, map và vị trí: client không bao giờ gửi các trường này.
// Hàm KHÔNG kiểm tên: route REST gọi `toCharacterName` trước; seed bot cố ý ghi thẳng tên `Bot001…` (D-46).
import { type Appearance, progressionForExp, type Race, starterVitals, StoredAppearanceSchema } from '@dw/shared';
import type { Prisma } from '@prisma/client';
import { type StarterSpawn, starterSpawn } from './starter-spawn';

export interface StarterCharacterInput {
  accountId: string;
  /** Tên hiển thị đã chuẩn hoá (NFC + trim). */
  name: string;
  /** lowercase(NFC(name)); NOT NULL khi còn sống (characters_name_normalized_alive_check). */
  nameNormalized: string;
  race: Race;
  /** Dạng wire (không có `v`, PROTOCOL.md mục 4); `gender` bắt buộc (D-40). */
  appearance: Appearance;
}

const STARTER_EXP = 0n;

export function buildStarterCharacter(
  input: StarterCharacterInput,
  spawn: StarterSpawn = starterSpawn(),
): Prisma.CharacterUncheckedCreateInput {
  const { hp, ki } = starterVitals(input.race); // HP/KI đầy theo race/races.ts (D-15)
  // Cột JSON lưu `{ v: 1, ...appearance }`; parse để chắc chắn đúng dạng trước khi ghi (A-124).
  const appearance = StoredAppearanceSchema.parse({ v: 1, ...input.appearance });
  return {
    accountId: input.accountId,
    name: input.name,
    nameNormalized: input.nameNormalized,
    race: input.race,
    appearance,
    level: progressionForExp(STARTER_EXP).level, // = 1, luôn khớp exp theo config/progression.ts (D-37)
    exp: STARTER_EXP,
    hp,
    ki,
    mapId: spawn.mapId,
    posX: spawn.x,
    posY: spawn.y,
    facing: spawn.facing,
  };
}
