import { isReservedName, toCharacterName } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  assertBotSeedAllowed,
  BOT_COUNT_MAX,
  botIdentity,
  BotSeedConfigError,
  requireBotPassword,
  seedBots,
} from './bots.seed';

describe('botIdentity (D-46, A-106)', () => {
  it('3 chữ số đệm 0, email miền bot, tên nhân vật BotNNN', () => {
    expect(botIdentity(1)).toEqual({
      username: 'bot001',
      email: 'bot001@bots.dragonworld.local',
      characterName: 'Bot001',
      characterNameNormalized: 'bot001',
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
    });
    expect(botIdentity(20).username).toBe('bot020');
    expect(botIdentity(BOT_COUNT_MAX).username).toBe('bot999');
  });

  it('tộc xoay vòng, bot lẻ nam, bot chẵn nữ', () => {
    expect([1, 2, 3, 4].map((i) => botIdentity(i).race)).toEqual(['HUMAN', 'SPIRIT', 'BLOOD', 'HUMAN']);
    expect([1, 2].map((i) => botIdentity(i).appearance.gender)).toEqual(['MALE', 'FEMALE']);
  });

  it('ngoài 1..999 → RangeError', () => {
    for (const bad of [0, 1000, 1.5, -1]) expect(() => botIdentity(bad)).toThrow(RangeError);
  });

  it('tên bot là tên dành riêng: người chơi không đặt được, seed ghi thẳng (D-42, D-46)', () => {
    const bot = botIdentity(7);
    expect(isReservedName(bot.characterNameNormalized)).toBe(true);
    expect(toCharacterName(bot.characterName)).toEqual({ ok: false, code: 'NAME_RESERVED' });
    expect(bot.characterName.toLowerCase()).toBe(bot.characterNameNormalized);
  });
});

describe('cấu hình seed:bots', () => {
  it('production → từ chối', () => {
    expect(() => assertBotSeedAllowed('production')).toThrow(BotSeedConfigError);
    expect(() => assertBotSeedAllowed('development')).not.toThrow();
    expect(() => assertBotSeedAllowed(undefined)).not.toThrow();
  });

  it('SEED_BOT_PASSWORD bắt buộc, 8–128 ký tự; lỗi chỉ ghi tên biến', () => {
    expect(() => requireBotPassword(undefined)).toThrow(/SEED_BOT_PASSWORD/);
    expect(() => requireBotPassword('')).toThrow(BotSeedConfigError);
    const short = 'abc1234';
    try {
      requireBotPassword(short);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(BotSeedConfigError);
      expect((err as Error).message).not.toContain(short);
    }
    expect(() => requireBotPassword('x'.repeat(129))).toThrow(BotSeedConfigError);
    expect(requireBotPassword('x'.repeat(8))).toBe('x'.repeat(8));
  });

  it('count ngoài 1..999 → RangeError trước khi chạm DB', async () => {
    const prisma = {
      $transaction: () => {
        throw new Error('không được gọi');
      },
    };
    await expect(seedBots(prisma as never, { count: 0, passwordHash: 'h' })).rejects.toThrow(RangeError);
    await expect(seedBots(prisma as never, { count: 1000, passwordHash: 'h' })).rejects.toThrow(RangeError);
  });
});
