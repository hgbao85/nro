// Hai lớp nền parallax của một theme (C5.2, ASSETS.md mục 4.9, A-220): TileSprite cố định theo màn hình
// (`scrollFactor 0`), phủ đúng khung nhìn, texture phóng ART_SCALE; vị trí cuộn lấy từ `parallaxLayout` của cùng frame.
// Khung nhìn cao hơn ảnh lớp xa thì phần trên được tô bằng màu dải trời trên cùng của lớp xa (không hở mép).
import Phaser from 'phaser';
import { MEADOW_SKY_TOP, VILLAGE_SKY_BLUE } from '../assets/procedural/parallax/parallax-palettes';
import { ART_SCALE, parallaxKey, type MapTheme } from '../assets/texture-keys';
import type { Vec2 } from '../bridge/game-events';
import type { ParallaxLayout } from '../systems/parallax-system';
import { Depth } from './depths';

/** Màu dải trên cùng của `bg_{theme}_far` (0xRRGGBB). */
const SKY_TOP_RGBA: Readonly<Record<MapTheme, number>> = { village: VILLAGE_SKY_BLUE, meadow: MEADOW_SKY_TOP };

export function skyFillColor(theme: MapTheme): number {
  return SKY_TOP_RGBA[theme] >>> 8;
}

/** Kích thước nguyên (làm tròn lên) và chỉ đổi khi khác: TileSprite cấp lại canvas nội bộ mỗi lần đổi kích thước. */
function resize(o: Phaser.GameObjects.TileSprite, w: number, h: number): void {
  const iw = Math.max(1, Math.ceil(w));
  const ih = Math.max(1, Math.ceil(h));
  if (o.width !== iw || o.height !== ih) o.setSize(iw, ih);
}

export class ParallaxLayers {
  private readonly far: Phaser.GameObjects.TileSprite;
  private readonly near: Phaser.GameObjects.TileSprite;
  private readonly sky: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, theme: MapTheme) {
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(
      o: T,
      depth: number,
    ): T => {
      o.setScrollFactor(0);
      o.setDepth(depth);
      return o;
    };
    this.sky = fixed(scene.add.rectangle(0, 0, 1, 1, skyFillColor(theme)).setOrigin(0, 0), Depth.SKY_FILL);
    this.far = fixed(scene.add.tileSprite(0, 0, 1, 1, parallaxKey(theme, 'far')).setOrigin(0, 0), Depth.FAR);
    this.near = fixed(scene.add.tileSprite(0, 0, 1, 1, parallaxKey(theme, 'near')).setOrigin(0, 0), Depth.NEAR);
    this.far.setTileScale(ART_SCALE, ART_SCALE);
    this.near.setTileScale(ART_SCALE, ART_SCALE);
    this.sky.setVisible(false);
  }

  /** `origin` = toạ độ thế giới của góc trên trái màn hình cho object cố định (xem camera-adapter.ts). */
  apply(layout: ParallaxLayout, origin: Vec2): void {
    const { far, near, skyFillH } = layout;
    this.far.setPosition(origin.x, origin.y + skyFillH);
    resize(this.far, far.w, far.h);
    this.far.setTilePosition(far.tileX / ART_SCALE, far.tileY / ART_SCALE);
    this.near.setPosition(origin.x, origin.y + near.y);
    resize(this.near, near.w, near.h);
    this.near.setTilePosition(near.tileX / ART_SCALE, 0);
    if (skyFillH > 0) {
      this.sky.setPosition(origin.x, origin.y);
      // phủ chồng 1 px xuống lớp xa để không lộ khe do làm tròn
      if (this.sky.width !== Math.ceil(far.w) || this.sky.height !== Math.ceil(skyFillH) + 1) {
        this.sky.setSize(Math.ceil(far.w), Math.ceil(skyFillH) + 1);
      }
      this.sky.setVisible(true);
    } else {
      this.sky.setVisible(false);
    }
  }

  destroy(): void {
    this.far.destroy();
    this.near.destroy();
    this.sky.destroy();
  }
}
