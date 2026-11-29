import { Global, Module } from '@nestjs/common';
import { DomainEventBus } from './domain-event-bus';

/** Global: auth, character phát event; session (M3) đăng ký nhận mà không import module phát (AR-06). */
@Global()
@Module({ providers: [DomainEventBus], exports: [DomainEventBus] })
export class EventsModule {}
