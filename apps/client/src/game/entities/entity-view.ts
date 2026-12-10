// Mặt hiển thị của một nhân vật mà EntityRegistry điều khiển (C3.7). Bản Phaser là `PlayerView`; test dùng bản giả.
import type { AnimId } from '@dw/shared';
import type { CharacterTextureKey } from '../assets/texture-keys';

export interface EntityView {
  readonly textureKey: CharacterTextureKey | null;
  /** Gắn texture (và nhãn); gọi lại với cùng key thì làm mới tham chiếu texture nếu texture đã được sinh lại. */
  bind(textureKey: CharacterTextureKey, label: string): void;
  /** Nameplate chỉ vẽ lại khi chữ đổi. */
  setLabel(label: string): void;
  setLabelVisible(v: boolean): void;
  /** Độ mờ của sprite và nameplate (LINKDEAD 0,5, A-306). */
  setAlpha(a: number): void;
  render(x: number, y: number, anim: AnimId, facingLeft: boolean, zoom: number): void;
  setVisible(v: boolean): void;
  destroy(): void;
}
