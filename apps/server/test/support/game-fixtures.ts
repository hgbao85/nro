// Nhân vật chơi được cho integration test M3: ghi thẳng dòng `characters` bằng `buildStarterCharacter` (cùng dữ liệu
// với POST /api/characters), có thể đặt sẵn map/vị trí/EXP để kiểm portal, rơi khỏi đáy map, cấp (D-37).
// Tên hiển thị dạng `Tc{số}_{số}`: đúng CHARACTER_NAME_REGEX, duy nhất trong lượt test, không chứa chữ có nghĩa.
import { randomInt } from 'node:crypto';
import { type AccountRole, type Appearance, levelForExp, type MapId, type Race } from '@dw/shared';
import type { AppConfig } from '../../src/infra/config/app-config';
import type { PrismaService } from '../../src/infra/prisma/prisma.service';
import { buildStarterCharacter } from '../../src/modules/character/character-factory';
import { starterSpawn } from '../../src/modules/character/starter-spawn';
import { createTestPlayer, type TestPlayer } from './player-fixtures';

type FixturePrisma = Pick<PrismaService, 'character'>;

export interface PlayableCharacterOptions {
  mapId?: MapId;
  x?: number;
  y?: number;
  facing?: 'LEFT' | 'RIGHT';
  exp?: bigint;
  race?: Race;
}

const DEFAULT_APPEARANCE: Appearance = { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 };

let sequence = 0;

/** Tên hiển thị duy nhất trong lượt test (≤ 16 ký tự). */
export function uniqueDisplayLabel(): string {
  sequence += 1;
  return `Tc${sequence}_${randomInt(0, 100_000_000)}`.slice(0, 16);
}

export async function createPlayableCharacter(
  prisma: FixturePrisma,
  accountId: string,
  opts: PlayableCharacterOptions = {},
): Promise<{ id: string }> {
  const label = uniqueDisplayLabel();
  const start = starterSpawn();
  const data = buildStarterCharacter(
    {
      accountId,
      name: label,
      nameNormalized: label.toLowerCase(),
      race: opts.race ?? 'HUMAN',
      appearance: DEFAULT_APPEARANCE,
    },
    {
      mapId: opts.mapId ?? start.mapId,
      x: opts.x ?? start.x,
      y: opts.y ?? start.y,
      facing: opts.facing ?? start.facing,
    },
  );
  if (opts.exp !== undefined) {
    data.exp = opts.exp;
    data.level = levelForExp(opts.exp);
  }
  return prisma.character.create({ data, select: { id: true } });
}

export interface PlayerWithCharacter {
  player: TestPlayer;
  characterId: string;
}

/** Tài khoản + phiên + access token (`createTestPlayer`) kèm một nhân vật chơi được. */
export async function playerWithCharacter(
  prisma: Pick<PrismaService, 'account' | 'authSession' | 'character'>,
  config: Pick<AppConfig, 'JWT_ACCESS_SECRET' | 'ACCESS_TOKEN_TTL_SEC'>,
  opts: PlayableCharacterOptions & { role?: AccountRole } = {},
): Promise<PlayerWithCharacter> {
  const player = await createTestPlayer(prisma, config, opts.role ?? 'PLAYER');
  const { id } = await createPlayableCharacter(prisma, player.accountId, opts);
  return { player, characterId: id };
}
