// SessionModule (ARCHITECTURE.md mục 5, P1-26, P1-33, P1-34): gateway `/game`, handshake, vòng đời phiên (LINKDEAD,
// resume), middleware C→S, vi phạm, presence, domain event, cổng và thứ tự tắt server. Phụ thuộc auth
// (AccessTokenVerifier, PendingRevocations), world, movement, character, server-status, chat (handler `chat:send`, báo
// tắt server); Redis/Prisma/audit/events là module global. Không export gì: module khác không gọi session.
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CharacterModule } from '../character';
import { ChatModule, ChatService } from '../chat';
import { InputProcessor, MovementModule } from '../movement';
import { ServerStatusModule } from '../server-status';
import { GAME_CLOCK, type GameClock, GameLoopService, MetricsService, WorldModule, WorldService } from '../world';
import { C2S_HANDLERS, type C2SHandlerMap } from './c2s-handler';
import { SocketConnectionLimiter } from './connection-limiter';
import { EventRateLimiter } from './event-limiter';
import { GameShutdownService } from './game-shutdown.service';
import { GameGateway } from './game.gateway';
import { createChatSendHandler } from './handlers/chat-send.handler';
import { createMapReadyHandler } from './handlers/map-ready.handler';
import { createMoveInputHandler } from './handlers/move-input.handler';
import { createTimePingHandler } from './handlers/time-ping.handler';
import { HandshakeTombstones } from './handshake-tombstones';
import { HandshakeService } from './handshake.service';
import { InboundPipeline } from './inbound-pipeline';
import { PresenceService } from './presence.service';
import { SessionRevocationCheck } from './revocation-check';
import { SessionAttacher } from './session-attacher';
import { SessionDiscipline } from './session-discipline';
import { SessionEventsListener } from './session-events.listener';
import { SessionLifecycle } from './session-lifecycle.service';
import { SessionPlanStep } from './session-plan-step';
import { SessionRegistry } from './session-registry';
import { ShutdownGate } from './shutdown-gate';
import { ShutdownOutcome } from './shutdown-outcome';

@Module({
  imports: [AuthModule, WorldModule, MovementModule, CharacterModule, ServerStatusModule, ChatModule],
  providers: [
    GameGateway,
    HandshakeService,
    SocketConnectionLimiter,
    SessionRevocationCheck,
    HandshakeTombstones,
    SessionPlanStep,
    SessionAttacher,
    SessionRegistry,
    SessionDiscipline,
    SessionLifecycle,
    InboundPipeline,
    EventRateLimiter,
    PresenceService,
    SessionEventsListener,
    GameShutdownService,
    ShutdownGate,
    ShutdownOutcome,
    {
      provide: C2S_HANDLERS,
      useFactory: (
        input: InputProcessor,
        metrics: MetricsService,
        clock: GameClock,
        discipline: SessionDiscipline,
        world: WorldService,
        loop: GameLoopService,
        chat: ChatService,
      ): C2SHandlerMap => ({
        'move:input': createMoveInputHandler({ input, metrics, clock, control: discipline }),
        'map:ready': createMapReadyHandler({ world, clock }),
        'time:ping': createTimePingHandler({ loop }),
        'chat:send': createChatSendHandler({ chat, clock }),
      }),
      inject: [
        InputProcessor,
        MetricsService,
        GAME_CLOCK,
        SessionDiscipline,
        WorldService,
        GameLoopService,
        ChatService,
      ],
    },
  ],
})
export class SessionModule {}
