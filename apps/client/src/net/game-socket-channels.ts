// Phân phối của GameSocket: listener theo event S→C (theo thứ tự đăng ký; game đăng ký trước `connect()`), listener
// đổi trạng thái kết nối và listener cổng gameplay D-29. Một handler ném lỗi không chặn các handler còn lại và không
// làm hỏng vòng event của Socket.IO (lỗi được ghi console).
import type { ServerToClientEvents } from '@dw/shared';
import type { ConnectionState, GameServerEventName } from './game-socket-types';

/** Mọi event S→C mà game nhận được (trừ `kicked`, `error` do GameSocket tự xử lý). */
export const GAME_SERVER_EVENTS: readonly GameServerEventName[] = [
  'session:welcome',
  'map:enter',
  'entity:spawn',
  'entity:despawn',
  'entity:update',
  'world:snapshot',
  'player:stats',
  'chat:message',
  'system:notice',
  'time:pong',
];

/** Trường chuỗi của một payload chưa kiểm (kicked.reason, error.code…); thiếu hoặc sai kiểu → ''. */
export function readPayloadString(payload: unknown, key: string): string {
  if (typeof payload !== 'object' || payload === null) return '';
  const value: unknown = (payload as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

type PayloadHandler = (payload: unknown) => void;
type ConnectionListener = (state: ConnectionState, attempt: number) => void;
type GateListener = (open: boolean) => void;

function subscribe<T>(set: Set<T>, fn: T): () => void {
  set.add(fn);
  return () => {
    set.delete(fn);
  };
}

function safeCall(label: string, call: () => void): void {
  try {
    call();
  } catch (err) {
    console.error(`[game-socket] handler ${label} lỗi`, err);
  }
}

export class GameSocketChannels {
  private readonly events = new Map<GameServerEventName, Set<PayloadHandler>>();
  private readonly connection = new Set<ConnectionListener>();
  private readonly gate = new Set<GateListener>();

  on<K extends GameServerEventName>(event: K, handler: ServerToClientEvents[K]): () => void {
    let set = this.events.get(event);
    if (set === undefined) {
      set = new Set<PayloadHandler>();
      this.events.set(event, set);
    }
    // Payload của `event` đúng kiểu `ServerToClientEvents[K]` theo hợp đồng dây (DEV kiểm bằng S2C_DEV_SCHEMAS).
    return subscribe(set, handler as PayloadHandler);
  }

  onConnection(fn: ConnectionListener): () => void {
    return subscribe(this.connection, fn);
  }

  onGate(fn: GateListener): () => void {
    return subscribe(this.gate, fn);
  }

  dispatch(event: GameServerEventName, payload: unknown): void {
    const set = this.events.get(event);
    if (set === undefined) return;
    for (const fn of [...set]) safeCall(event, () => fn(payload));
  }

  notifyConnection(state: ConnectionState, attempt: number): void {
    for (const fn of [...this.connection]) safeCall('connection', () => fn(state, attempt));
  }

  notifyGate(open: boolean): void {
    for (const fn of [...this.gate]) safeCall('gate', () => fn(open));
  }
}
