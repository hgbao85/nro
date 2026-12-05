// Công cụ dev đổi HP/KI/EXP (P1-24, D-16; ARCHITECTURE.md mục 12; A-206). Chỉ tồn tại khi NODE_ENV=development và
// DEV_TOOLS=true (module không được nạp thì route 404).
// - Quyền: chủ nhân vật; người khác phải là ADMIN và không BANNED theo dòng DB đọc lại (không tin claim JWT); sai → 404.
// - Online: đổi RAM trước (outbound gửi `player:stats`, `entity:update` nếu đổi cấp, ≤ 1 tick), rồi lưu ngay qua
//   PersistenceService; chỉ trả 200 khi DB đã ghi, ghi lỗi → 503 (RAM giữ giá trị mới, tiếp tục thử lưu).
// - Offline: trong khoá theo tài khoản của nhân vật, chờ bản chờ lưu (≤ 5 s, quá hạn → 503) rồi ghi DB có khoá dòng.
import { type DevSetStatsRequest, levelForExp, type PlayerStatsPayload, toPlayerStatsPayload } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit';
import type { AuthContext } from '../auth';
import { CharacterPersistenceService, CharacterRepository, type RequestMeta } from '../character';
import { AccountLocks, PersistenceService, type PlayerEntity, toStatsPayload, WorldService } from '../world';
import { type ComputedVitals, computeVitals } from './dev-stats-patch';

/** Thời gian chờ tối đa bản chờ lưu của nhân vật offline trước khi ghi thẳng DB (A-206, AR-14). */
export const DEV_OFFLINE_SAVE_WAIT_MS = 5_000;

interface AppliedStats {
  stats: PlayerStatsPayload;
  vitals: ComputedVitals;
  online: boolean;
}

@Injectable()
export class DevStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly characters: CharacterRepository,
    private readonly characterPersistence: CharacterPersistenceService,
    private readonly world: WorldService,
    private readonly persistence: PersistenceService,
    private readonly accountLocks: AccountLocks,
    private readonly audit: AuditService,
  ) {}

  async setStats(
    auth: AuthContext,
    characterId: string,
    req: DevSetStatsRequest,
    meta: RequestMeta,
  ): Promise<PlayerStatsPayload> {
    const target = await this.characters.findAlive(characterId);
    if (target === null) throw new AppError('CHARACTER_NOT_FOUND');
    if (target.accountId !== auth.accountId) await this.assertAdmin(auth.accountId);

    const entity = this.world.findByCharacter(characterId);
    const applied =
      entity !== undefined
        ? await this.applyOnline(entity, req)
        : await this.accountLocks.runExclusive(target.accountId, () => this.applyOffline(characterId, req));

    const { vitals } = applied;
    this.audit.record({
      action: 'dev.stats.set',
      actorAccountId: auth.accountId,
      characterId,
      targetType: 'character',
      targetId: characterId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: {
        ...(req.hp !== undefined ? { hp: vitals.hp } : {}),
        ...(req.ki !== undefined ? { ki: vitals.ki } : {}),
        ...(req.exp !== undefined ? { exp: vitals.exp.toString() } : {}),
        level: vitals.level,
        online: applied.online,
      },
    });
    return applied.stats;
  }

  /** Người gọi không phải chủ: role/status đọc lại từ DB (A-206). */
  private async assertAdmin(accountId: string): Promise<void> {
    const actor = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: { role: true, status: true },
    });
    if (actor === null || actor.role !== 'ADMIN' || actor.status === 'BANNED') {
      throw new AppError('CHARACTER_NOT_FOUND');
    }
  }

  private async applyOnline(e: PlayerEntity, req: DevSetStatsRequest): Promise<AppliedStats> {
    const vitals = computeVitals({ race: e.profile.race, hp: e.hp, ki: e.ki, exp: e.exp }, req);
    this.world.setVitals(e, vitals);
    const outcome = await this.persistence.saveNow(this.world.snapshotFor(e));
    if (outcome === 'gone') throw new AppError('CHARACTER_NOT_FOUND');
    if (outcome === 'failed') throw AppError.serviceUnavailable();
    return { stats: toStatsPayload(e), vitals, online: true };
  }

  /** Chạy trong khoá tài khoản của nhân vật: không handshake nào nạp nhân vật này trong lúc ghi. */
  private async applyOffline(characterId: string, req: DevSetStatsRequest): Promise<AppliedStats> {
    const entity = this.world.findByCharacter(characterId);
    if (entity !== undefined) return this.applyOnline(entity, req); // vừa vào game trước khi lấy được khoá
    if (!(await this.persistence.whenIdle(characterId, DEV_OFFLINE_SAVE_WAIT_MS))) {
      throw AppError.serviceUnavailable();
    }
    const out = await this.characterPersistence.applyOfflineVitals(characterId, (cur) => computeVitals(cur, req));
    if (out === 'gone') throw new AppError('CHARACTER_NOT_FOUND');
    const vitals: ComputedVitals = { hp: out.hp, ki: out.ki, exp: out.exp, level: levelForExp(out.exp) };
    return { stats: toPlayerStatsPayload(out), vitals, online: false };
  }
}
