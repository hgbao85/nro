import { Module } from '@nestjs/common';
import { CharacterModule } from '../character';
import { MovementModule } from '../movement';
import { AccountLocks } from './account-locks';
import { AutosavePhase } from './autosave.phase';
import { GAME_CLOCK, realClock } from './clock';
import { EidAllocator } from './eid-allocator';
import { GameLoopService } from './game-loop.service';
import { HousekeepingPhase } from './housekeeping.phase';
import { LifecyclePhase } from './lifecycle.phase';
import { MapInstanceManager } from './map-instance-manager';
import { MetricsService } from './metrics.service';
import { OutboundPhase } from './outbound.phase';
import { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import { SimulationPhase } from './simulation.phase';
import { TransferPhase } from './transfer.phase';
import { WorldTransport } from './world-transport';
import { WorldService } from './world.service';

/**
 * `modules/world` (P1-27..P1-30, P1-32..P1-34): entity, khu, game loop 20 Hz và các phase của tick (gồm autosave,
 * hết grace LINKDEAD), lưu trạng thái RAM. Phụ thuộc map (module global), movement, character, config, audit; không
 * bao giờ import session hay chat: các module đó phản ứng qua listener (`WorldService.onLeave`).
 */
@Module({
  imports: [MovementModule, CharacterModule],
  providers: [
    { provide: GAME_CLOCK, useValue: realClock },
    WorldTransport,
    EidAllocator,
    PlayerDirectory,
    MapInstanceManager,
    AccountLocks,
    PersistenceService,
    MetricsService,
    LifecyclePhase,
    SimulationPhase,
    TransferPhase,
    OutboundPhase,
    AutosavePhase,
    HousekeepingPhase,
    GameLoopService,
    WorldService,
  ],
  exports: [
    WorldService,
    WorldTransport,
    GameLoopService,
    PersistenceService,
    AccountLocks,
    MetricsService,
    GAME_CLOCK,
  ],
})
export class WorldModule {}
