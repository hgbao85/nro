// Dữ liệu tần suất thấp của màn Game cho React (HUD, cửa sổ, lớp phủ) — ARCHITECTURE.md mục 6.3. Chỉ ghi từ
// `session:welcome.you`, `player:stats`, `entity:update` (cấp của mình), `map:enter`, `time:pong` và đổi trạng thái kết
// nối; snapshot, spawn và input không bao giờ đi qua đây (AR-02). Store vanilla: game-session ghi, React đọc qua hook.
// Từ M4 giữ thêm mốc mất/nối lại kết nối cho lớp phủ `reconnect-overlay` (AR-16, A-311) và lý do của `kicked-dialog`
// (A-312).
import {
  parseInstanceId,
  type Appearance,
  type MapId,
  type PlayerStatsPayload,
  type Race,
  type SessionWelcomeYou,
} from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ConnectionState, GameNoticeCode } from '../net/game-socket-types';

/** Cửa sổ của HUD (phím C, M, O). */
export type HudWindow = 'character-info' | 'world-map' | 'settings';

/** Kick hiện `kicked-dialog` (AR-16, A-312); kick khác đổi màn như M3. */
export type KickedDialogReason = Extract<GameNoticeCode, 'KICKED_ELSEWHERE' | 'KICKED_VIOLATION' | 'KICKED_IDLE'>;

/** Nguyên nhân mất kết nối hiện trên lớp phủ: mất mạng thường, hoặc server báo khởi động lại (`SERVER_SHUTDOWN`). */
export type LossCause = 'network' | 'server-restart';

/**
 * Lỗi chặn màn Game, hiện khung `game-error` (app/game-status-overlay.tsx). `closed`: socket đã đóng sau lần đăng xuất
 * lỗi mà người chơi đóng cửa sổ Cài đặt (A-310).
 */
export type HudFatal =
  { kind: 'version' } | { kind: 'server' } | { kind: 'map-load' } | { kind: 'chunk' } | { kind: 'closed' };

/** Hiện lớp phủ mất kết nối sau 1 s (AR-16). Khai ở state vì state không import features. */
export const RECONNECT_OVERLAY_DELAY_MS = 1_000;

export interface HudSelf {
  eid: number;
  characterId: string;
  name: string;
  race: Race;
  level: number;
  appearance: Appearance;
}

export interface HudMap {
  mapId: MapId;
  instanceId: string;
  /** Số khu tách từ `instanceId` bằng `parseInstanceId` dùng chung; sai dạng → 0. */
  instanceNo: number;
}

export interface HudState {
  self: HudSelf | null;
  stats: PlayerStatsPayload | null;
  map: HudMap | null;
  /** `null` trước `time:pong` đầu tiên (HUD hiện "— ms", A-229). */
  pingMs: number | null;
  connection: ConnectionState;
  reconnectAttempt: number;
  openWindow: HudWindow | null;
  touchMenuOpen: boolean;
  /** true sau lần hiện thế giới đầu tiên (`scene:transition { phase: 'done' }`); ẩn màn chờ `game-loading`. */
  worldShown: boolean;
  fatal: HudFatal | null;
  /** Lý do của `kicked-dialog` đang hiện; null khi không có. */
  kicked: KickedDialogReason | null;
  /** `performance.now()` lúc vào `reconnecting`; null khi đang sống hoặc đã dừng hẳn. */
  lostAt: number | null;
  /** `performance.now()` lúc về `active` sau một lần mất đã hiện lớp phủ (≥ RECONNECT_OVERLAY_DELAY_MS). */
  recoveredAt: number | null;
  lossCause: LossCause | null;
}

export interface HudActions {
  setSelf(you: SessionWelcomeYou): void;
  setLevel(level: number): void;
  setStats(s: PlayerStatsPayload): void;
  setMap(mapId: MapId, instanceId: string): void;
  setPing(ms: number | null): void;
  /** Ghi trạng thái kết nối và mốc mất/nối lại theo bảng của `connectionTimes` (`now` = performance.now()). */
  setConnection(state: ConnectionState, attempt: number, now: number): void;
  /** Gọi khi nhận `kicked SERVER_SHUTDOWN`, trước lần `reconnecting` kế tiếp. */
  setLossCause(cause: LossCause): void;
  setKicked(reason: KickedDialogReason | null): void;
  toggleWindow(w: HudWindow): void;
  /**
   * Mở cửa sổ `w`. Hợp đồng M3 gọi hành động này là `openWindow`, trùng tên trường dữ liệu `HudState.openWindow`
   * (một giá trị không thể vừa là chuỗi vừa là hàm), nên hành động mang tên `openHudWindow`.
   */
  openHudWindow(w: HudWindow): void;
  closeWindow(): void;
  setTouchMenuOpen(open: boolean): void;
  setWorldShown(shown: boolean): void;
  setFatal(f: HudFatal | null): void;
  reset(): void;
}

export type HudStoreState = HudState & HudActions;
export type HudStore = StoreApi<HudStoreState>;

const INITIAL: HudState = {
  self: null,
  stats: null,
  map: null,
  pingMs: null,
  connection: 'idle',
  reconnectAttempt: 0,
  openWindow: null,
  touchMenuOpen: false,
  worldShown: false,
  fatal: null,
  kicked: null,
  lostAt: null,
  recoveredAt: null,
  lossCause: null,
};

type ConnectionTimes = Pick<HudState, 'lostAt' | 'recoveredAt' | 'lossCause'>;

/**
 * Mốc mất/nối lại sau khi chuyển sang `state` (hàm thuần):
 * - `reconnecting`: giữ `lostAt` cũ (hoặc `now`), bỏ `recoveredAt`, nguyên nhân mặc định `network`;
 * - `connecting`, `loading-map`: không đổi (lần nối lại chưa xong tới khi về `active`);
 * - `active`: `recoveredAt = now` chỉ khi lần mất đã đủ lâu để hiện lớp phủ; xoá `lostAt`, nguyên nhân;
 * - `kicked`, `failed`, `closed`, `idle`: xoá hết (không còn gì để báo nối lại).
 */
export function connectionTimes(prev: ConnectionTimes, state: ConnectionState, now: number): ConnectionTimes {
  switch (state) {
    case 'reconnecting':
      return { lostAt: prev.lostAt ?? now, recoveredAt: null, lossCause: prev.lossCause ?? 'network' };
    case 'connecting':
    case 'loading-map':
      return prev;
    case 'active': {
      const shown = prev.lostAt !== null && now - prev.lostAt >= RECONNECT_OVERLAY_DELAY_MS;
      return { lostAt: null, recoveredAt: shown ? now : null, lossCause: null };
    }
    case 'kicked':
    case 'failed':
    case 'closed':
    case 'idle':
      return { lostAt: null, recoveredAt: null, lossCause: null };
  }
}

export function createHudStore(): HudStore {
  return createStore<HudStoreState>()((set) => ({
    ...INITIAL,
    setSelf: (you) =>
      set({
        self: {
          eid: you.eid,
          characterId: you.characterId,
          name: you.name,
          race: you.race,
          level: you.level,
          appearance: { ...you.appearance },
        },
      }),
    setLevel: (level) => set((s) => (s.self === null || s.self.level === level ? s : { self: { ...s.self, level } })),
    setStats: (stats) => set({ stats }),
    setMap: (mapId, instanceId) =>
      set({ map: { mapId, instanceId, instanceNo: parseInstanceId(instanceId)?.instanceNo ?? 0 } }),
    setPing: (pingMs) => set((s) => (s.pingMs === pingMs ? s : { pingMs })),
    setConnection: (connection, reconnectAttempt, now) =>
      set((s) => {
        const t = connectionTimes(s, connection, now);
        return { connection, reconnectAttempt, lostAt: t.lostAt, recoveredAt: t.recoveredAt, lossCause: t.lossCause };
      }),
    setLossCause: (lossCause) => set({ lossCause }),
    setKicked: (kicked) => set({ kicked }),
    toggleWindow: (w) => set((s) => ({ openWindow: s.openWindow === w ? null : w })),
    openHudWindow: (w) => set({ openWindow: w }),
    closeWindow: () => set({ openWindow: null }),
    setTouchMenuOpen: (touchMenuOpen) => set({ touchMenuOpen }),
    setWorldShown: (worldShown) => set({ worldShown }),
    setFatal: (fatal) => set({ fatal }),
    reset: () => set({ ...INITIAL }),
  }));
}

export const hudStore = createHudStore();
