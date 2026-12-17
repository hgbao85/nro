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
// `GET /api/dev/metrics` (P1-35, D-19). Trường cấp trên tính trên cửa sổ trượt `windowMs` (≈ 10 s), trừ
// `bytesSent.total`/`bytesRecv.total` (từ lúc khởi động); `totals` là bộ đếm cộng dồn từ lúc khởi động để client tự trừ
// hai mẫu bất kỳ (`diffDevMetricsTotals`). Byte theo `engineFrameBytes` (PROTOCOL.md mục 6.7), chỉ đếm từ sự kiện
// `connection` của socket `/game`.
export interface DevTickCounts {
  ran: number;
  skipped: number;
  slow: number; // > 25 ms
  overrun: number; // > 50 ms
}
export interface DevByteCounter {
  total: number; // từ lúc khởi động
  perClientPerSec: number; // byte ÷ (tổng thời gian kết nối của các client trong cửa sổ, giây)
}
export interface DevMetricsTotals {
  monoMs: number; // đồng hồ đơn điệu của server lúc lấy mẫu; chỉ dùng để trừ hai mẫu
  ticksRan: number;
  ticksSkipped: number;
  ticksSlow: number;
  ticksOverrun: number;
  bytesSent: number;
  bytesRecv: number;
  packetsSent: number;
  packetsRecv: number;
  clientMs: number; // tổng (ms) thời gian kết nối của mọi socket đã đo: mẫu số của perClientPerSec
  snapshotsSkipped: number; // snapshot bị bỏ vì bộ đệm ghi đầy (mục 6.5)
  inputQueueDropped: number; // input bị bỏ vì tràn hàng đợi (mục 7.2)
  inputQueueDepthCounts: number[]; // phần tử i = số lần hàng đợi input sâu đúng i (0..INPUT_QUEUE_MAX) ngay trước mô phỏng
}
export interface DevMetricsClient {
  eid: number;
  connectedMs: number; // từ lúc bắt đầu đo socket (sự kiện `connection`)
  bytesSent: number;
  bytesRecv: number;
  packetsSent: number;
  packetsRecv: number;
}
export interface DevProcessMetrics {
  rssBytes: number;
  heapUsedBytes: number;
  cpuUserUs: number; // cộng dồn từ lúc khởi động (process.cpuUsage)
  cpuSystemUs: number;
}
export interface DevMetricsResponse {
  sampledAt: string;
  windowMs: number;
  tickHz: number; // tick đã chạy trong cửa sổ ÷ số giây, không tính tick bị bỏ, làm tròn 0.1
  tickMs: { p50: number; p95: number; p99: number }; // 200 tick gần nhất
  tickCounts: DevTickCounts;
  sockets: number;
  rooms: number;
  entitiesByRoom: Record<string, number>; // key: 'map:dawn_village:1'
  bytesSent: DevByteCounter;
  bytesRecv: DevByteCounter;
  inputQueueDepthP95: number;
  inputQueueDropped: number;
  snapshotsSkipped: number;
  process: DevProcessMetrics;
  totals: DevMetricsTotals;
  clients?: DevMetricsClient[]; // chỉ khi `?clients=1`
}
export interface DevMetricsQuery {
  clients?: '0' | '1';
}
