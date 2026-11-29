// DomainEventBus: phát/nhận domain event đồng bộ trong một tiến trình (GĐ1 chỉ có một tiến trình game).
// Handler lỗi (ném lỗi hoặc trả promise bị reject) chỉ được log, không làm hỏng nơi phát hay handler khác.
// GĐ9 nhiều tiến trình: thay phần chuyển phát bằng Redis pub/sub mà không đổi interface.
import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../utils/describe-error';
import type { DomainEvent, DomainEventHandler, DomainEventOf, DomainEventType } from './domain-events';

export type {
  DomainEvent,
  DomainEventHandler,
  DomainEventOf,
  DomainEventType,
  SessionRevokedReason,
} from './domain-events';

type AnyHandler = (event: DomainEvent) => unknown;

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function';

@Injectable()
export class DomainEventBus {
  private readonly logger = new Logger('DomainEventBus');
  private readonly handlers = new Map<DomainEventType, Set<AnyHandler>>();

  publish(event: DomainEvent): void {
    const set = this.handlers.get(event.type);
    if (set === undefined) return;
    for (const handler of [...set]) {
      try {
        const result = handler(event);
        if (isPromiseLike(result)) result.then(undefined, (err: unknown) => this.logFailure(event.type, err));
      } catch (err) {
        this.logFailure(event.type, err);
      }
    }
  }

  /** Đăng ký handler cho một loại event; trả hàm huỷ đăng ký. */
  subscribe<T extends DomainEventType>(type: T, handler: DomainEventHandler<T>): () => void {
    const wrapped: AnyHandler = (event) => (event.type === type ? handler(event as DomainEventOf<T>) : undefined);
    let set = this.handlers.get(type);
    if (set === undefined) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(wrapped);
    return () => {
      const current = this.handlers.get(type);
      if (current === undefined) return;
      current.delete(wrapped);
      if (current.size === 0) this.handlers.delete(type);
    };
  }

  /** Số handler đang đăng ký (cho test và log chẩn đoán). */
  listenerCount(type: DomainEventType): number {
    return this.handlers.get(type)?.size ?? 0;
  }

  private logFailure(type: DomainEventType, err: unknown): void {
    this.logger.error({ msg: 'domain_event.handler_failed', type, error: describeError(err) });
  }
}
