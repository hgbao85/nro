// Tên event Socket.IO và kiểu event có định kiểu (PROTOCOL.md mục 3.1, 5.1, 5.2).
import type {
  AccountRole,
  AckCallback,
  ChatMessagePayload,
  ChatSendPayload,
  EntityDespawnPayload,
  EntitySpawnPayload,
  EntityUpdatePayload,
  ErrorPayload,
  KickedPayload,
  MapEnterPayload,
  MapReadyPayload,
  MoveInput,
  PlayerStatsPayload,
  SessionWelcomePayload,
  SystemNoticePayload,
  TimePingPayload,
  TimePongPayload,
  WorldSnapshot,
} from './payloads';

/** 4 event client → server của GĐ1; mọi tên khác là `UNKNOWN_EVENT`. */
export const C2S = {
  MOVE_INPUT: 'move:input',
  MAP_READY: 'map:ready',
  CHAT_SEND: 'chat:send',
  TIME_PING: 'time:ping',
} as const;
export type C2SEventName = (typeof C2S)[keyof typeof C2S];

/** 12 event server → client; `kicked` và `error` là ngoại lệ có chủ đích của quy ước `domain:action` (D-08, D-10). */
export const S2C = {
  SESSION_WELCOME: 'session:welcome',
  MAP_ENTER: 'map:enter',
  ENTITY_SPAWN: 'entity:spawn',
  ENTITY_DESPAWN: 'entity:despawn',
  ENTITY_UPDATE: 'entity:update',
  WORLD_SNAPSHOT: 'world:snapshot',
  PLAYER_STATS: 'player:stats',
  CHAT_MESSAGE: 'chat:message',
  SYSTEM_NOTICE: 'system:notice',
  KICKED: 'kicked',
  ERROR: 'error',
  TIME_PONG: 'time:pong',
} as const;
export type S2CEventName = (typeof S2C)[keyof typeof S2C];

/** Allowlist tên event C→S (PROTOCOL.md mục 3.4 bước 1). */
export const C2S_EVENTS: ReadonlySet<string> = new Set<string>(Object.values(C2S));
export const isC2SEventName = (name: string): name is C2SEventName => C2S_EVENTS.has(name);

export interface ClientToServerEvents {
  'move:input': (input: MoveInput) => void;
  'map:ready': (payload: MapReadyPayload, ack: AckCallback) => void;
  'chat:send': (payload: ChatSendPayload, ack: AckCallback) => void;
  'time:ping': (payload: TimePingPayload) => void;
}

export interface ServerToClientEvents {
  'session:welcome': (p: SessionWelcomePayload) => void;
  'map:enter': (p: MapEnterPayload) => void;
  'entity:spawn': (p: EntitySpawnPayload) => void;
  'entity:despawn': (p: EntityDespawnPayload) => void;
  'entity:update': (p: EntityUpdatePayload) => void;
  'world:snapshot': (s: WorldSnapshot) => void;
  'player:stats': (p: PlayerStatsPayload) => void;
  'chat:message': (p: ChatMessagePayload) => void;
  'system:notice': (p: SystemNoticePayload) => void;
  kicked: (p: KickedPayload) => void;
  error: (p: ErrorPayload) => void;
  'time:pong': (p: TimePongPayload) => void;
}

/** `socket.data`, chỉ middleware handshake được gán (PROTOCOL.md mục 11.3). */
export interface SocketData {
  accountId: string;
  sid: string;
  role: AccountRole;
  characterId: string;
  eid: number;
  ip: string;
  connectedAt: number;
}
