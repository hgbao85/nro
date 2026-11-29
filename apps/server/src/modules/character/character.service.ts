// Nghiệp vụ nhân vật REST (P1-23; PROTOCOL.md mục 10.5, DATABASE.md mục 4.2, 11.5; D-15, D-40, D-42).
// - Tạo: `toCharacterName` (nơi duy nhất chuẩn hoá tên) → transaction khoá dòng tài khoản (`SELECT … FOR UPDATE`) để
//   request song song không vượt MAX_CHARACTERS_PER_ACCOUNT; unique `name_normalized` bắt trùng tên → 409 NAME_TAKEN.
// - Xoá mềm: `deletedAt = now`, `nameNormalized = NULL` (giải phóng tên ngay), `version + 1`; `confirmName` so khớp
//   chính xác sau NFC + trim. Id của tài khoản khác trả y như id không tồn tại (404, chống IDOR).
import {
  type CharacterListResponse,
  type CharacterSummary,
  type CreateCharacterRequest,
  toCharacterName,
} from '@dw/shared';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DomainEventBus } from '../../common/events/domain-event-bus';
import { AppError } from '../../common/errors/app-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { buildStarterCharacter } from './character-factory';
import { CHARACTER_SUMMARY_SELECT, type CharacterSummaryRow, toCharacterSummary } from './character.mapper';
import { starterSpawn } from './starter-spawn';

/** IP và User-Agent của request, chỉ để ghi audit. */
export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** So khớp tên xác nhận xoá: NFC + trim rồi so chính xác, phân biệt hoa thường (DATABASE.md mục 11.5). */
export function confirmNameMatches(confirmName: string, currentName: string): boolean {
  return confirmName.normalize('NFC').trim() === currentName;
}

@Injectable()
export class CharacterService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @InjectConfig() private readonly config: AppConfig,
    private readonly audit: AuditService,
    private readonly events: DomainEventBus,
  ) {}

  /** Nạp spawn khởi đầu lúc khởi động: map hỏng thì server không lên, thay vì lỗi ở lần tạo nhân vật đầu tiên. */
  onModuleInit(): void {
    starterSpawn();
  }

  /** Nhân vật còn sống của tài khoản, sắp theo createdAt tăng dần (PROTOCOL.md mục 10.5). */
  async list(accountId: string): Promise<CharacterListResponse> {
    const rows = await this.prisma.character.findMany({
      where: { accountId, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: CHARACTER_SUMMARY_SELECT,
    });
    return { characters: rows.map(toCharacterSummary), maxCharacters: this.config.MAX_CHARACTERS_PER_ACCOUNT };
  }

  async create(accountId: string, body: CreateCharacterRequest, meta: RequestMeta): Promise<CharacterSummary> {
    const rule = toCharacterName(body.name);
    if (!rule.ok) throw new AppError(rule.code); // NAME_INVALID | NAME_RESERVED (400)
    let row: CharacterSummaryRow;
    try {
      row = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM accounts WHERE id = ${accountId}::uuid FOR UPDATE`; // tuần tự hoá theo tài khoản
        if (locked.length === 0) throw new AppError('AUTH_INVALID');
        const alive = await tx.character.count({ where: { accountId, deletedAt: null } });
        if (alive >= this.config.MAX_CHARACTERS_PER_ACCOUNT) throw new AppError('CHARACTER_LIMIT');
        const data = buildStarterCharacter({ accountId, ...rule.value, race: body.race, appearance: body.appearance });
        return tx.character.create({ data, select: CHARACTER_SUMMARY_SELECT });
      }); // maxWait/timeout mặc định: PRISMA_TX_OPTIONS (infra/prisma)
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError('NAME_TAKEN'); // P2002 trên name_normalized
      throw err;
    }
    this.audit.record({
      action: 'character.create',
      actorAccountId: accountId,
      characterId: row.id,
      targetType: 'character',
      targetId: row.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { name: row.name, race: row.race, gender: body.appearance.gender },
    });
    return toCharacterSummary(row);
  }

  async remove(accountId: string, characterId: string, confirmName: string, meta: RequestMeta): Promise<void> {
    const character = await this.prisma.character.findFirst({
      where: { id: characterId, accountId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (character === null) throw new AppError('CHARACTER_NOT_FOUND');
    if (!confirmNameMatches(confirmName, character.name)) throw new AppError('CONFIRM_NAME_MISMATCH');

    const { count } = await this.prisma.character.updateMany({
      where: { id: character.id, accountId, deletedAt: null },
      data: { deletedAt: new Date(), nameNormalized: null, version: { increment: 1 } },
    });
    if (count !== 1) throw new AppError('CHARACTER_NOT_FOUND'); // một request xoá khác đã thắng
    this.audit.record({
      action: 'character.delete',
      actorAccountId: accountId,
      characterId: character.id,
      targetType: 'character',
      targetId: character.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { name: character.name },
    });
    // Gateway (M3) kick socket đang chơi nhân vật này (`kicked CHARACTER_DELETED`), lưu rồi gỡ entity. Phát SAU khi
    // xoá mềm đã ghi: lần lưu sau đó trả 'gone' và không ghi lại (DATABASE.md mục 11.4, 11.5). Bus tự nuốt lỗi handler.
    this.events.publish({ type: 'CharacterDeleted', accountId, characterId: character.id });
  }
}
