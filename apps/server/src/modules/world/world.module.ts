import { Module } from '@nestjs/common';
import { CharacterModule } from '../character';
import { MovementModule } from '../movement';
import { AccountLocks } from './account-locks';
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
 * `modules/world` (P1-27..P1-30, P1-32): entity, khu, game loop 20 Hz và các phase của tick, lưu trạng thái RAM.
 * Phụ thuộc map (module global), movement, character, config, audit; không bao giờ import session (S2.4).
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
