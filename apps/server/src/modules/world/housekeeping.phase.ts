// Bước 6 của tick (ARCHITECTURE.md mục 8.2), mỗi HOUSEKEEPING_EVERY_TICKS tick: kick IDLE_TIMEOUT người có socket mà
// không thao tác quá IDLE_TIMEOUT_MS (kick hoãn tới sau tick, A-199) và huỷ khu số ≥ 2 trống quá 60 s (AR-11).
import { Injectable } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { MapInstanceManager } from './map-instance-manager';
import { PlayerDirectory } from './player-directory';
import type { TickContext, TickPhase } from './tick-context';
import { HOUSEKEEPING_EVERY_TICKS } from './world.constants';

@Injectable()
export class HousekeepingPhase implements TickPhase {
  constructor(
    private readonly directory: PlayerDirectory,
    private readonly instances: MapInstanceManager,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  run(ctx: TickContext): void {
    if (ctx.tick % HOUSEKEEPING_EVERY_TICKS !== 0) return;
    for (const e of this.directory.all()) {
      if (e.link === null || ctx.nowMs - e.lastActiveAt <= this.config.IDLE_TIMEOUT_MS) continue;
      ctx.defer(() => e.link?.kick('IDLE_TIMEOUT'));
    }
    this.instances.reapEmpty(ctx.nowMs);
  }
}
