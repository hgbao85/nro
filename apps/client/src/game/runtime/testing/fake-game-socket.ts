// GameSocketPort giả cho test của runtime: test tự phát event server, mở/đóng cổng gameplay, đếm handler còn đăng ký.
// Game không gửi chat; `sendChat` chỉ ghi lại chữ và trả `OFFLINE` khi cổng đóng (để thoả cổng chung).
import type { MapReadyPayload, ServerToClientEvents } from '@dw/shared';
import type {
  ChatSendResult,
  ConnectionState,
  GameServerEventName,
  GameSocketPort,
} from '../../../net/game-socket-types';

type AnyHandler = (...args: never[]) => void;

export class FakeGameSocket implements GameSocketPort {
  connection: ConnectionState = 'idle';
  reconnectAttempt = 0;
  errorsReceived = 0;
  gateOpen = false;
  readonly inputs: [number, number][] = [];
  readonly readies: MapReadyPayload[] = [];
  readonly chats: string[] = [];
  private readonly handlers = new Map<string, Set<AnyHandler>>();
  private readonly gates = new Set<(open: boolean) => void>();
  private readonly conns = new Set<(state: ConnectionState, attempt: number) => void>();

  on<K extends GameServerEventName>(event: K, handler: ServerToClientEvents[K]): () => void {
    const set = this.handlers.get(event) ?? new Set<AnyHandler>();
    set.add(handler);
    this.handlers.set(event, set);
    return () => {
      set.delete(handler);
    };
  }

  onConnectionChange(fn: (state: ConnectionState, attempt: number) => void): () => void {
    this.conns.add(fn);
    return () => {
      this.conns.delete(fn);
    };
  }

  onGameplayGate(fn: (open: boolean) => void): () => void {
    this.gates.add(fn);
    return () => {
      this.gates.delete(fn);
    };
  }

  canSendGameplay(): boolean {
    return this.gateOpen;
  }

  sendInput(seq: number, buttons: number): boolean {
    if (!this.gateOpen) return false;
    this.inputs.push([seq, buttons]);
    return true;
  }

  sendMapReady(payload: MapReadyPayload): void {
    this.readies.push(payload);
  }

  sendChat(text: string): Promise<ChatSendResult> {
    if (!this.gateOpen) return Promise.resolve({ ok: false, code: 'OFFLINE' });
    this.chats.push(text);
    return Promise.resolve({ ok: true });
  }

  /** Server gửi một event. */
  fire<K extends GameServerEventName>(event: K, ...args: Parameters<ServerToClientEvents[K]>): void {
    for (const h of [...(this.handlers.get(event) ?? [])]) {
      (h as unknown as (...a: Parameters<ServerToClientEvents[K]>) => void)(...args);
    }
  }

  setGate(open: boolean): void {
    this.gateOpen = open;
    for (const fn of [...this.gates]) fn(open);
  }

  handlerCount(event?: GameServerEventName): number {
    if (event !== undefined) return this.handlers.get(event)?.size ?? 0;
    let n = this.gates.size + this.conns.size;
    for (const set of this.handlers.values()) n += set.size;
    return n;
  }
}
