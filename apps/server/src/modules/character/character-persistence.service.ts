// Ghi trạng thái nhân vật xuống DB (DATABASE.md mục 11.4; ARCHITECTURE.md mục 8.5, 12).
// - `saveRuntimeState`: ghi giá trị tuyệt đối các cột do RAM sở hữu; `updateMany` với `deletedAt: null` nên nhân vật đã
//   xoá mềm trả 'gone' và không bị ghi lại (A-152). Không bao giờ ghi gold/gems (D-34).
// - `applyOfflineVitals` (công cụ dev, nhân vật không có trong RAM): khoá dòng `SELECT … FOR UPDATE` trong transaction,
//   tính giá trị mới từ giá trị hiện tại rồi ghi, trả dữ liệu dựng `player:stats`.
import type { PlayerStatsSource } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import type { CharacterRuntimeSnapshot, OfflineVitals, OfflineVitalsInput } from './character-runtime';
import { isUuid } from './character.repository';

@Injectable()
export class CharacterPersistenceService {
  constructor(private readonly prisma: PrismaService) {}

  async saveRuntimeState(s: CharacterRuntimeSnapshot): Promise<'saved' | 'gone'> {
    const { count } = await this.prisma.character.updateMany({
      where: { id: s.characterId, deletedAt: null },
      data: {
        mapId: s.mapId,
        posX: s.posX,
        posY: s.posY,
        facing: s.facing,
        hp: s.hp,
        ki: s.ki,
        level: s.level,
        exp: s.exp,
        power: s.power,
        potential: s.potential,
        hpPoints: s.hpPoints,
        kiPoints: s.kiPoints,
        atkPoints: s.atkPoints,
        defPoints: s.defPoints,
        playTimeSec: s.playTimeSec,
      },
    });
    return count === 1 ? 'saved' : 'gone';
  }

  async applyOfflineVitals(
    characterId: string,
    compute: (row: OfflineVitalsInput) => OfflineVitals,
  ): Promise<PlayerStatsSource | 'gone'> {
    if (!isUuid(characterId)) return 'gone';
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM characters WHERE id = ${characterId}::uuid AND deleted_at IS NULL FOR UPDATE`;
      if (locked.length === 0) return 'gone' as const;
      const cur = await tx.character.findUniqueOrThrow({
        where: { id: characterId },
        select: { race: true, hp: true, ki: true, exp: true, power: true, potential: true, gold: true },
      });
      const next = compute({ race: cur.race, hp: cur.hp, ki: cur.ki, exp: cur.exp });
      await tx.character.update({
        where: { id: characterId },
        data: { hp: next.hp, ki: next.ki, exp: next.exp, level: next.level },
        select: { id: true },
      });
      return {
        race: cur.race,
        hp: next.hp,
        ki: next.ki,
        exp: next.exp,
        power: cur.power,
        potential: cur.potential,
        gold: cur.gold,
      };
    });
  }
}
