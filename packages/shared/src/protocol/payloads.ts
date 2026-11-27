// Kiểu dữ liệu trên dây (PROTOCOL.md mục 2.1, 2.3, 3.2, 4, 5). Kiểu REST ở `rest-payloads.ts` (mục 10).
import type { AnimId } from '../constants/game';
import type { ErrorCode, HandshakeErrorCode, KickReason } from './codes';

// ---- Kiểu cơ bản (mục 4) ----
export type Race = 'HUMAN' | 'SPIRIT' | 'BLOOD';
export type AccountRole = 'PLAYER' | 'MODERATOR' | 'GM' | 'ADMIN';
export type Gender = 'MALE' | 'FEMALE'; // nhãn UI "Nam"/"Nữ"; chỉ là ngoại hình, không ảnh hưởng chỉ số (D-40)
export interface Appearance {
  gender: Gender; // bắt buộc
  hairStyle: number; // 0..3
  hairColor: number; // 0..3
  outfitColor: number; // 0..2
}
export type Facing = 'left' | 'right';

// ---- Handshake (mục 2.1, 2.3) ----
export interface HandshakeAuth {
  token: string; // access JWT HS256, sống 15 phút (D-12)
  characterId: string; // UUID nhân vật đã chọn ở màn CharacterSelect
  protocolVersion: number; // PROTOCOL_VERSION của bundle client
  clientVersion: string; // semver, ví dụ "0.1.0"
}
export interface AccessTokenClaims {
  sub: string;
  sid: string;
  role: AccountRole;
  iat: number;
  exp: number;
}
export interface ConnectErrorData {
  code: HandshakeErrorCode;
  message: string;
  retryAfterMs?: number;
}

// ---- Phong bì ack (mục 3.2) ----
export type AckOk<T extends object = Record<never, never>> = { ok: true } & T;
export interface AckErr {
  ok: false;
  code: ErrorCode;
  message?: string;
  retryAfterMs?: number;
}
export type Ack<T extends object = Record<never, never>> = AckOk<T> | AckErr;
export type AckCallback<T extends object = Record<never, never>> = (res: Ack<T>) => void;

// ---- C→S (mục 5.3–5.6) ----
export type MoveInput = [seq: number, buttons: number]; // seq uint32 ≥ 1, buttons 0..BUTTONS_MAX
export interface MapReadyPayload {
  mapId: string;
  instanceId: string;
}
export type ChatSendChannel = 'map'; // GĐ6 mở rộng: 'world' | 'private' | 'party' | 'guild'
export interface ChatSendPayload {
  channel: ChatSendChannel;
  text: string;
}
export interface TimePingPayload {
  clientTime: number; // performance.now() của client, ms
}

// ---- S→C (mục 5.7–5.16) ----
export interface SessionWelcomeYou {
  eid: number;
  characterId: string;
  name: string;
  race: Race;
  level: number;
  appearance: Appearance;
}
export interface SessionLimits {
  chatMaxLen: number;
  chatRateCount: number;
  chatRateWindowMs: number;
  inputMaxPerSec: number;
}
export interface SessionWelcomePayload {
  protocolVersion: number;
  serverTime: number; // epoch ms lúc tạo message
  tick: number; // tick hiện tại dạng số thực, cùng nghĩa với time:pong.tick
  tickRate: number; // 20
  snapshotEveryNTicks: number; // giá trị env thực tế
  resumed: boolean; // true: gắn lại entity cũ (reconnect trong grace hoặc đăng nhập đè cùng nhân vật)
  you: SessionWelcomeYou;
  limits?: SessionLimits;
}

export type MapEnterReason = 'login' | 'portal' | 'respawn' | 'resume';
export interface MapEnterPayload {
  mapId: string;
  instanceId: string; // '{mapId}:{instanceNo}', room tương ứng 'map:' + instanceId
  mapVersion: number; // thuộc tính map 'version' (int) trong Tiled
  spawn: { x: number; y: number; facing: Facing };
  reason: MapEnterReason;
}

export interface EntitySpawn {
  eid: number;
  kind: 'player';
  name: string;
  race: Race;
  level: number;
  appearance: Appearance;
  x: number; // số nguyên
  y: number; // số nguyên
  anim: AnimId;
  flags: number;
}
export interface EntitySpawnPayload {
  tick: number;
  entities: EntitySpawn[];
}
export interface EntityDespawnPayload {
  eids: number[];
}
export interface EntityUpdatePayload {
  eid: number; // có ít nhất một trong hai trường dưới
  level?: number;
  name?: string;
}

export type SelfTuple = [x: number, y: number, vx: number, vy: number, flags: number]; // 2 chữ số thập phân
export type EntityTuple = [eid: number, x: number, y: number, anim: number, flags: number]; // số nguyên
export type WorldSnapshot = [tick: number, ackSeq: number, self: SelfTuple, entities: EntityTuple[]];

export interface PlayerStatsPayload {
  hp: number; // số nguyên
  hpMax: number;
  ki: number;
  kiMax: number;
  exp: string; // BigInt dạng chuỗi thập phân
  expToNext: string; // = expThreshold(level + 1); ở cấp tối đa = exp (mục 5.13, D-37)
  level: number;
  power: string;
  potential: string;
  gold: string;
}

export type ChatMessageChannel = 'map' | 'system';
export interface ChatMessagePayload {
  channel: ChatMessageChannel;
  from?: { eid: number; name: string }; // kênh 'map' luôn có; kênh 'system' không có
  text: string;
  ts: number; // epoch ms server lúc phát
}
export type SystemNoticeKind = 'info' | 'warning' | 'maintenance' | 'event';
export interface SystemNoticePayload {
  kind: SystemNoticeKind;
  text: string; // server soạn sẵn tiếng Việt, client hiển thị nguyên văn (A-15)
  ttlMs?: number; // mặc định 5000
}

export interface KickedPayload {
  reason: KickReason;
  message: string;
}
export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  event?: string;
}
export interface TimePongPayload {
  clientTime: number;
  serverTime: number;
  tick: number;
}
