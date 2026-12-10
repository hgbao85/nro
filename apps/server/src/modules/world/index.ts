// Barrel của modules/world: module khác (session, dev-tools) chỉ import từ đây.
export { AccountLocks, LockWaitTimeoutError } from './account-locks';
export { activate } from './activation';
export { saveSlotsFor } from './autosave.phase';
export { GAME_CLOCK, type GameClock, realClock } from './clock';
export { type ClientView, createClientView, type LastSent, resetClientView } from './client-view';
export { GameLoopService } from './game-loop.service';
export type { GameNamespace, GameSocket } from './game-socket.types';
export { MapInstance } from './map-instance';
export { type TickMetrics, MetricsService } from './metrics.service';
export { PersistenceService, type SaveOutcome } from './persistence.service';
export type { PlayerEntity, PlayerLifecycle, PlayerProfile } from './player-entity';
export type { PlayerLink } from './player-link';
export { toRuntimeSnapshot, toStatsPayload } from './player-snapshot';
export { systemChatEcho } from './system-chat-echo';
export type { TickContext, TickPhase, TransferRequest } from './tick-context';
export { WorldTransport } from './world-transport';
export { type FreshEntry, type LeaveCause, type LeaveListener, type VitalsPatch, WorldService } from './world.service';
export { WorldModule } from './world.module';
