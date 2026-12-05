// Bước 8–9 của handshake (PROTOCOL.md mục 2.2): đọc presence (chỉ để log bản ghi của tiến trình khác; kết nối mới luôn
// thắng, D-10), lập kế hoạch từ RAM, rồi kiểm sức chứa (bỏ qua khi resume; takeover trừ chỗ entity sắp gỡ, A-197).
// Dùng ở lần lập đầu (HandshakeService) và lần lập lại duy nhất của bước 10 (SessionAttacher).
import type { MapId } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock, WorldService } from '../world';
import type { HandshakeDeadline } from './handshake-deadline';
import { HandshakeRejection } from './handshake-rejection';
import { PresenceService } from './presence.service';
import { SessionRegistry } from './session-registry';
import { planSession, type SessionPlan } from './session-planner';

export interface PlanStepInput {
  accountId: string;
  characterId: string;
}

@Injectable()
export class SessionPlanStep {
  private readonly logger = new Logger('SessionPlanStep');

  constructor(
    private readonly presence: PresenceService,
    private readonly registry: SessionRegistry,
    private readonly world: WorldService,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  /** Bước 8. Redis lỗi → INTERNAL. */
  async plan(input: PlanStepInput, deadline: HandshakeDeadline): Promise<SessionPlan> {
    let record;
    try {
      record = await deadline.run(this.presence.read(input.accountId), 'presence');
    } catch (err) {
      throw err instanceof HandshakeRejection ? err : new HandshakeRejection('INTERNAL');
    }
    if (record !== null && record.instanceId !== this.config.GAME_INSTANCE_ID) {
      this.logger.log({ msg: 'session.presence_foreign', accountId: input.accountId, instanceId: record.instanceId });
    }
    return planSession({
      accountId: input.accountId,
      characterId: input.characterId,
      nowMs: this.clock.now(),
      current: this.registry.currentForAccount(input.accountId),
      entities: this.world.findByAccount(input.accountId),
    });
  }

  /** Bước 9. */
  assertCapacity(plan: SessionPlan, mapId: MapId): void {
    if (plan.kind === 'resume') return;
    if (!this.world.canPlace(mapId, plan.evictEntities)) throw new HandshakeRejection('SERVER_FULL');
  }
}
