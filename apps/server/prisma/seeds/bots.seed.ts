// Tài khoản bot dev `bot001…botNNN` cho tools/load-bot (DATABASE.md mục 11.3; D-20, D-46, A-106).
// - Luôn 3 chữ số đệm 0, SEED_BOT_COUNT từ 1 đến 999; email `botNNN@bots.dragonworld.local`; role PLAYER.
// - Mỗi tài khoản đúng 1 nhân vật còn sống `BotNNN`, tạo qua đường seed nội bộ: gọi thẳng `buildStarterCharacter` với
//   tên định sẵn, CỐ Ý không gọi `toCharacterName`, vì `bot` + chữ số là tên dành riêng của D-42 mà người chơi không đặt
//   được qua `POST /api/characters` (người chơi không giả được bot).
// - Idempotent: upsert theo `usernameNormalized`, chỉ tạo nhân vật khi tài khoản chưa có nhân vật còn sống.
import { type Appearance, PASSWORD_MAX_LEN, PASSWORD_MIN_LEN, type Race, RACE_IDS } from '@dw/shared';
import type { PrismaClient } from '@prisma/client';
import { buildStarterCharacter } from '../../src/modules/character/character-factory';
import { type StarterSpawn, starterSpawn } from '../../src/modules/character/starter-spawn';
import { TERMS_VERSION } from './terms.seed';

export const BOT_COUNT_MAX = 999;
export const BOT_EMAIL_DOMAIN = 'bots.dragonworld.local';

/** Lỗi cấu hình của `pnpm seed:bots`: message chỉ chứa TÊN biến, không bao giờ chứa giá trị. */
export class BotSeedConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BotSeedConfigError';
  }
}

/** Chỉ dành cho dev: NODE_ENV=production → từ chối (D-20, DATABASE.md mục 11.3). */
export function assertBotSeedAllowed(nodeEnv: string | undefined): void {
  if (nodeEnv === 'production')
    throw new BotSeedConfigError('seed:bots chỉ dành cho môi trường dev (NODE_ENV=production)');
}

/** SEED_BOT_PASSWORD bắt buộc, 8–128 ký tự; không có mật khẩu mặc định trong code (D-20, NT1-41). */
export function requireBotPassword(raw: string | undefined): string {
  if (raw === undefined || raw.length === 0) throw new BotSeedConfigError('Thiếu biến môi trường SEED_BOT_PASSWORD');
  if (raw.length < PASSWORD_MIN_LEN || raw.length > PASSWORD_MAX_LEN) {
    throw new BotSeedConfigError(`SEED_BOT_PASSWORD phải dài ${PASSWORD_MIN_LEN}–${PASSWORD_MAX_LEN} ký tự`);
  }
  return raw;
}

export interface BotIdentity {
  username: string; // bot001
  email: string; // bot001@bots.dragonworld.local
  characterName: string; // Bot001
  characterNameNormalized: string; // bot001
  race: Race;
  appearance: Appearance;
}

/** Bot thứ `index` (1..999): tộc xoay vòng HUMAN → SPIRIT → BLOOD, bot lẻ nam, bot chẵn nữ (D-40). */
export function botIdentity(index: number): BotIdentity {
  if (!Number.isInteger(index) || index < 1 || index > BOT_COUNT_MAX) {
    throw new RangeError(`chỉ số bot ngoài 1..${BOT_COUNT_MAX}: ${index}`);
  }
  const no = String(index).padStart(3, '0');
  return {
    username: `bot${no}`,
    email: `bot${no}@${BOT_EMAIL_DOMAIN}`,
    characterName: `Bot${no}`,
    characterNameNormalized: `bot${no}`,
    race: RACE_IDS[(index - 1) % RACE_IDS.length] ?? 'HUMAN',
    appearance: { gender: index % 2 === 1 ? 'MALE' : 'FEMALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
  };
}

export interface BotSeedOptions {
  count: number;
  /** Một hash argon2id dùng chung cho mọi bot (chỉ dev); không bao giờ nhận mật khẩu rõ ở đây. */
  passwordHash: string;
  /** Mặc định: spawn khởi đầu nạp từ file map (starterSpawn). */
  spawn?: StarterSpawn;
}

export interface BotSeedResult {
  createdAccounts: number;
  updatedAccounts: number;
  createdCharacters: number;
  /** Tên `botNNN` đã thuộc tài khoản khác email bot (ví dụ người chơi tự đăng ký): không đụng tới. */
  skippedUsernames: string[];
}

type BotSeedPrisma = Pick<PrismaClient, '$transaction'>;
type BotOutcome = 'created' | 'updated' | 'skipped';

async function seedOne(
  prisma: BotSeedPrisma,
  bot: BotIdentity,
  options: BotSeedOptions,
): Promise<{ account: BotOutcome; character: boolean }> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.account.findUnique({
      where: { usernameNormalized: bot.username },
      select: { id: true, email: true },
    });
    if (existing !== null && existing.email !== bot.email) return { account: 'skipped', character: false };

    const account =
      existing === null
        ? await tx.account.create({
            data: {
              username: bot.username,
              usernameNormalized: bot.username,
              email: bot.email,
              passwordHash: options.passwordHash,
              role: 'PLAYER',
              termsVersion: TERMS_VERSION,
              termsAcceptedAt: new Date(),
            },
            select: { id: true },
          })
        : await tx.account.update({
            where: { id: existing.id },
            data: { passwordHash: options.passwordHash },
            select: { id: true },
          });
    // INSERT/UPDATE ở trên đã khoá dòng tài khoản tới hết transaction (như `SELECT … FOR UPDATE` của
    // POST /api/characters), nên hai lượt seed chạy song song không tạo 2 nhân vật cho cùng một bot.
    const alive = await tx.character.count({ where: { accountId: account.id, deletedAt: null } });
    if (alive === 0) {
      const data = buildStarterCharacter(
        {
          accountId: account.id,
          name: bot.characterName, // ghi thẳng, không qua toCharacterName (D-46)
          nameNormalized: bot.characterNameNormalized,
          race: bot.race,
          appearance: bot.appearance,
        },
        options.spawn ?? starterSpawn(),
      );
      await tx.character.create({ data, select: { id: true } });
    }
    return { account: existing === null ? 'created' : 'updated', character: alive === 0 };
  });
}

export async function seedBots(prisma: BotSeedPrisma, options: BotSeedOptions): Promise<BotSeedResult> {
  if (!Number.isInteger(options.count) || options.count < 1 || options.count > BOT_COUNT_MAX) {
    throw new RangeError(`SEED_BOT_COUNT phải từ 1 đến ${BOT_COUNT_MAX}`);
  }
  const result: BotSeedResult = { createdAccounts: 0, updatedAccounts: 0, createdCharacters: 0, skippedUsernames: [] };
  for (let i = 1; i <= options.count; i += 1) {
    const bot = botIdentity(i);
    const outcome = await seedOne(prisma, bot, options);
    if (outcome.account === 'created') result.createdAccounts += 1;
    else if (outcome.account === 'updated') result.updatedAccounts += 1;
    else result.skippedUsernames.push(bot.username);
    if (outcome.character) result.createdCharacters += 1;
  }
  return result;
}
