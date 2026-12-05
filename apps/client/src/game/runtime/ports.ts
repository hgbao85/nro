// Cổng giữa runtime (thuần TS, test được trong node) và các scene Phaser. WorldScene và TransitionScene cài đặt
// các interface này; runtime không import Phaser.
import type { ViewportSize } from '../game-types';
import type { LoadedMapView } from './map-data-loader';

export interface WorldPort {
  /** Huỷ view của map trước; dựng tilemap (3 layer hiển thị), decor, hiệu ứng portal, parallax; biên = kích thước map. */
  buildMap(map: LoadedMapView): void;
  /** Cùng map (respawn/resume): không dựng lại gì. */
  keepMap(): void;
  /** Đặt nhân vật ở spawn, camera về ngay giữa (không trượt). */
  placeSelf(x: number, y: number, facingLeft: boolean): void;
  /** Trong lúc fade-out và tải map: hình nhân vật và camera giữ khung cuối (A-233). */
  setRenderFrozen(frozen: boolean): void;
  /** Số texture trong TextureManager, không tính key bắt đầu bằng `__`. */
  textureCount(): number;
  /** Viewport đổi (`ui:viewport`): resize canvas và đặt lại camera. */
  resize(vp: ViewportSize): void;
}

export interface TransitionPort {
  cover(): void;
  isCovered(): boolean;
  fadeOut(): Promise<void>;
  fadeIn(): Promise<void>;
  /** 0..1; thanh tiến độ chỉ hiện khi đang phủ kín. */
  setProgress(p: number): void;
}

/** Cache tilemap của Phaser (`game.cache.tilemap`) dưới dạng tối thiểu. */
export interface TilemapCache {
  add(key: string, data: unknown): void;
  remove(key: string): void;
}
