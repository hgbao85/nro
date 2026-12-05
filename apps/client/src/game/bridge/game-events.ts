// Event bus có kiểu giữa React và Phaser (ARCHITECTURE.md mục 6.3): chỉ cho sự kiện rời rạc, tần suất thấp.
// Dữ liệu tần suất cao (snapshot, entity, input) không đi qua đây (AR-03). Thuần TS: features/ import được.

export interface Vec2 {
  x: number;
  y: number;
}

export interface MinimapUpdate {
  self: Vec2;
  others: Vec2[];
  portals: Vec2[];
  mapWidth: number;
  mapHeight: number;
}

export interface GameEventMap {
  // Phaser → React
  'scene:map-loading': { mapId: string; progress: number }; // 0, 0.3 (tmj), 0.7 (texture), 1 (đã dựng)
  'scene:map-ready': { mapId: string; instanceId: string };
  'scene:transition': { phase: 'fade-out' | 'loading' | 'fade-in' | 'done' };
  'minimap:update': MinimapUpdate; // ≤ 4 Hz
  // React → Phaser
  'ui:keyboard-capture': { source: 'window' | 'chat'; captured: boolean };
  'ui:settings': { musicVolume: number; sfxVolume: number; showNames: boolean; controlMode: 'auto' | 'pc' | 'mobile' };
  'ui:viewport': { cssWidth: number; cssHeight: number; landscape: boolean; dpr: number };
  'ui:sfx': { key: 'sfx_ui_click' };
}

type Handler<T> = (payload: T) => void;

export class TypedEventBus<M> {
  private handlers: { [K in keyof M]?: Set<Handler<M[K]>> } = {};

  /** Đăng ký; trả hàm huỷ đăng ký (gọi nhiều lần không lỗi). */
  on<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    const set = this.handlers[type] ?? new Set<Handler<M[K]>>();
    set.add(fn);
    this.handlers[type] = set;
    return () => {
      set.delete(fn);
    };
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    this.handlers[type]?.forEach((fn) => fn(payload));
  }

  /** Bỏ mọi handler (test; game tự huỷ từng đăng ký của mình trong `GameRuntime.dispose()`). */
  clear(): void {
    this.handlers = {};
  }
}

export const gameEvents = new TypedEventBus<GameEventMap>();
