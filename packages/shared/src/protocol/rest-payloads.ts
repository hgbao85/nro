// Kiểu body/phản hồi REST GĐ1 (PROTOCOL.md mục 10). Schema zod tương ứng ở `rest-schemas.ts`.
import type { ApiErrorCode } from './codes';
import type { AccountRole, Appearance, PlayerStatsPayload, Race } from './payloads';

// ---- Phong bì lỗi và kiểu dùng chung (mục 10.1, 10.3) ----
export interface ApiError {
  error: { code: ApiErrorCode; message: string; details?: { fields?: Record<string, string[]> } };
}
export interface AccountDto {
  id: string;
  username: string;
  email: string;
  role: AccountRole;
}
export interface AuthResponse {
  accessToken: string;
  account: AccountDto;
}
export interface CharacterSummary {
  id: string;
  name: string;
  race: Race;
  level: number;
  appearance: Appearance;
  mapId: string;
  createdAt: string; // ISO 8601 UTC
}
export type AnnouncementKind = 'MAINTENANCE' | 'EVENT';
export interface AnnouncementDto {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string; // văn bản thuần
  startsAt: string | null;
  endsAt: string | null;
}
export interface OkResponse {
  ok: true;
}

// ---- Auth (mục 10.5) ----
export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  acceptTerms: true;
  termsVersion: string;
}
export interface LoginRequest {
  login: string; // username hoặc email (có '@')
  password: string;
  rememberMe: boolean;
}
export type RefreshResponse = AuthResponse; // trả cả account để tab phát hiện tài khoản đã đổi (D-27)
export interface ForgotPasswordRequest {
  email: string;
}
export interface ResetPasswordRequest {
  token: string; // 43 ký tự base64url
  newPassword: string;
}
export interface MeResponse {
  account: AccountDto;
}

// ---- Public (mục 10.5) ----
export interface PublicStatusResponse {
  maintenance: { active: boolean; message: string | null; startsAt: string | null; endsAt: string | null };
  announcements: AnnouncementDto[]; // tối đa 10
  serverTime: number; // epoch ms
  protocolVersion: number;
  minClientVersion: string;
}
export interface TermsResponse {
  version: string;
  contentMarkdown: string;
}

// ---- Nhân vật (mục 10.5) ----
export interface CharacterListResponse {
  characters: CharacterSummary[];
  maxCharacters: number;
}
export interface CreateCharacterRequest {
  name: string;
  race: Race;
  appearance: Appearance;
}
export interface CreateCharacterResponse {
  character: CharacterSummary;
}
export interface DeleteCharacterRequest {
  confirmName: string;
}

// ---- Health (mục 10.5, D-19) ----
export interface HealthResponse {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
  redis: 'up' | 'down';
  uptimeSec: number;
  version: string;
}

// ---- Công cụ dev (D-16, chỉ khi NODE_ENV=development và DEV_TOOLS=true) ----
export interface DevSetStatsRequest {
  hp?: number; // ít nhất 1 trường
  ki?: number;
  exp?: string;
}
export interface DevSetStatsResponse {
  stats: PlayerStatsPayload;
}
export interface DevMetricsResponse {
  sampledAt: string;
  tickHz: number;
  tickMs: { p50: number; p95: number; p99: number };
  sockets: number;
  rooms: number;
  entitiesByRoom: Record<string, number>; // key: 'map:dawn_village:1'
  bytesSent: { total: number; perClientPerSec: number };
}
