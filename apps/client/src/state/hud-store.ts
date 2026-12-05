// Dữ liệu tần suất thấp của màn Game cho React (HUD, cửa sổ, lớp phủ) — ARCHITECTURE.md mục 6.3. Chỉ ghi từ
// `session:welcome.you`, `player:stats`, `entity:update` (cấp của mình), `map:enter`, `time:pong` và đổi trạng thái kết
// nối; snapshot, spawn và input không bao giờ đi qua đây (AR-02). Store vanilla: game-session ghi, React đọc qua hook.
import {
  parseInstanceId,
  type Appearance,
  type MapId,
  type PlayerStatsPayload,
  type Race,
  type SessionWelcomeYou,
} from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ConnectionState } from '../net/game-socket-types';

/** Cửa sổ của HUD; M4 thêm 'settings'. */
export type HudWindow = 'character-info' | 'world-map';

/** Lỗi chặn màn Game, hiện khung `game-error` (app/game-status-overlay.tsx). */
export type HudFatal = { kind: 'version' } | { kind: 'server' } | { kind: 'map-load' } | { kind: 'chunk' };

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
}

export interface HudActions {
  setSelf(you: SessionWelcomeYou): void;
  setLevel(level: number): void;
  setStats(s: PlayerStatsPayload): void;
  setMap(mapId: MapId, instanceId: string): void;
  setPing(ms: number | null): void;
  setConnection(state: ConnectionState, attempt: number): void;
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
};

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
    setConnection: (connection, reconnectAttempt) => set({ connection, reconnectAttempt }),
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
