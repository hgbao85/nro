// Hình một nhân vật trong WorldScene (C5.3, C3.7): sprite gốc (0.5, 1) phóng ART_SCALE, animation chỉ đổi khi trạng
// thái đổi, nameplate là Phaser `Text` (chữ thuần, không parse thẻ HTML/BBCode, A-306) vẽ nét ở độ phân giải bằng zoom
// camera. Dùng cho nhân vật mình và cho pool view người chơi khác (EntityRegistry `bind` lại với texture khác); lúc ẩn
// thì dừng animation để view rảnh trong pool không tốn CPU.
import { AnimId } from '@dw/shared';
import Phaser from 'phaser';
import { ANIM_STATES, ART_SCALE, charAnimKey, charFrameName, type CharacterTextureKey } from '../assets/texture-keys';
import { Depth } from '../scenes/depths';
import type { EntityView } from './entity-view';

/** Font của UI: đọc biến CSS `--dw-font-ui` (app.css); không đọc được thì dùng bản sao này. */
const FALLBACK_FONT = "system-ui, 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif";
let uiFont: string | null = null;

function nameplateStyle(): Phaser.Types.GameObjects.Text.TextStyle {
  if (uiFont === null) {
    const css =
      typeof document === 'undefined'
        ? ''
        : getComputedStyle(document.documentElement).getPropertyValue('--dw-font-ui');
    uiFont = css.trim() === '' ? FALLBACK_FONT : css.trim();
  }
  return { fontFamily: uiFont, fontSize: '12px', color: '#f3efe6', stroke: '#1c1826', strokeThickness: 3 };
}

/** Khoảng từ chân tới đáy nameplate (đỉnh tóc ≈ 23 pixel art = 46 px thế giới trên chân). */
const NAMEPLATE_OFFSET_Y = 50;
const FIRST_FRAME = charFrameName('idle', 0);

export class PlayerView implements EntityView {
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private readonly plate: Phaser.GameObjects.Text;
  private key: CharacterTextureKey | null = null;
  private playing: string | null = null;
  private resolution = 1;
  private labelVisible = true;
  private visible = true;
  private alpha = 1;

  constructor(private readonly scene: Phaser.Scene) {
    this.plate = scene.add.text(0, 0, '', nameplateStyle()).setOrigin(0.5, 1).setDepth(Depth.NAMEPLATES);
    this.plate.setVisible(false);
  }

  get textureKey(): CharacterTextureKey | null {
    return this.key;
  }

  bind(textureKey: CharacterTextureKey, label: string): void {
    if (this.sprite === null) {
      this.sprite = this.scene.add.sprite(0, 0, textureKey, FIRST_FRAME).setOrigin(0.5, 1).setScale(ART_SCALE);
      this.sprite.setDepth(Depth.PLAYERS).setVisible(this.visible).setAlpha(this.alpha);
    } else if (this.key !== textureKey || this.sprite.texture !== this.scene.textures.get(textureKey)) {
      // Cùng key nhưng texture đã bị gỡ rồi sinh lại (A-172): phải trỏ sang texture mới.
      this.sprite.setTexture(textureKey, FIRST_FRAME);
    }
    this.key = textureKey;
    this.playing = null;
    this.setLabel(label);
  }

  setLabel(label: string): void {
    if (this.plate.text !== label) this.plate.setText(label);
  }

  setLabelVisible(v: boolean): void {
    this.labelVisible = v;
    this.plate.setVisible(v && this.visible && this.sprite !== null);
  }

  render(x: number, y: number, anim: AnimId, facingLeft: boolean, zoom: number): void {
    const sprite = this.sprite;
    const key = this.key;
    if (sprite === null || key === null) return;
    sprite.setPosition(x, y);
    sprite.setFlipX(facingLeft);
    const state = ANIM_STATES[anim] ?? ANIM_STATES[AnimId.IDLE];
    const animKey = charAnimKey(key, state);
    if (animKey !== this.playing && this.scene.anims.exists(animKey)) {
      sprite.play(animKey);
      this.playing = animKey;
    }
    this.plate.setPosition(Math.round(x), Math.round(y - NAMEPLATE_OFFSET_Y));
    if (zoom > 0 && zoom !== this.resolution) {
      this.resolution = zoom;
      this.plate.setResolution(zoom);
    }
    this.plate.setVisible(this.labelVisible && this.visible);
  }

  setAlpha(a: number): void {
    if (a === this.alpha) return;
    this.alpha = a;
    this.sprite?.setAlpha(a);
    this.plate.setAlpha(a);
  }

  setVisible(v: boolean): void {
    if (!v && this.visible && this.sprite !== null) {
      this.sprite.anims.stop();
      this.playing = null;
    }
    this.visible = v;
    this.sprite?.setVisible(v);
    this.plate.setVisible(v && this.labelVisible && this.sprite !== null);
  }

  destroy(): void {
    this.sprite?.destroy();
    this.sprite = null;
    this.plate.destroy();
    this.key = null;
    this.playing = null;
  }
}
