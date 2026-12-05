// Truy vấn nhân vật cho game (PROTOCOL.md mục 2.2 bước 5–7, DATABASE.md mục 11.4). `loadForPlay` là MỘT query: tài
// khoản (trạng thái, role) kèm nhân vật còn sống của chính tài khoản đó; id không phải UUID thì không truy vấn quan hệ
// (Postgres từ chối so cột uuid với chuỗi hỏng).
import type { Race } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { CHARACTER_PLAY_SELECT, type PlayLoad } from './character-runtime';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean => UUID_RE.test(value);

const ACCOUNT_PLAY_SELECT = { status: true, role: true } as const;

@Injectable()
export class CharacterRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadForPlay(accountId: string, characterId: string | null): Promise<PlayLoad> {
    if (!isUuid(accountId)) return { account: null, character: null };
    if (characterId === null || !isUuid(characterId)) {
      const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: ACCOUNT_PLAY_SELECT });
      return { account, character: null };
    }
    const row = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: {
        ...ACCOUNT_PLAY_SELECT,
        characters: { where: { id: characterId, deletedAt: null }, select: CHARACTER_PLAY_SELECT, take: 1 },
      },
    });
    if (row === null) return { account: null, character: null };
    return { account: { status: row.status, role: row.role }, character: row.characters[0] ?? null };
  }

  /** `last_login_at` khi handshake nạp nhân vật từ DB vào game (không ghi khi `resume`, DATABASE.md mục 11.4). */
  async touchLastLogin(characterId: string): Promise<void> {
    await this.prisma.character.updateMany({
      where: { id: characterId, deletedAt: null },
      data: { lastLoginAt: new Date() },
    });
  }

  /** Nhân vật còn sống (chưa xoá mềm) của bất kỳ tài khoản nào; công cụ dev tự kiểm quyền. */
  async findAlive(characterId: string): Promise<{ id: string; accountId: string; race: Race } | null> {
    if (!isUuid(characterId)) return null;
    return this.prisma.character.findFirst({
      where: { id: characterId, deletedAt: null },
      select: { id: true, accountId: true, race: true },
    });
  }
}
