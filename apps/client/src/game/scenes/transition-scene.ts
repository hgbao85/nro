// Lớp phủ trên cùng (ARCHITECTURE.md mục 6.4, C5.2): hình chữ nhật đen phủ cả canvas, fade-out/fade-in bằng tween
// alpha trong TRANSITION_FADE_MS, thanh tiến độ (Graphics, không chữ) chỉ hiện khi đang phủ kín. Bắt đầu ở trạng thái
// phủ kín (màn Game hiện `game-loading` cho tới lần hiện đầu tiên).
import Phaser from 'phaser';
import { TRANSITION_FADE_MS } from '../game-constants';
import type { TransitionPort } from '../runtime/ports';
import { SceneKey } from './scene-keys';

const BAR_COLOR = 0x46c1b5;
const BAR_TRACK_COLOR = 0x2a2438;

export interface TransitionSceneDeps {
  /** Gọi khi `create()` xong (startGame chờ tín hiệu này). */
  onCreate(): void;
}

export class TransitionScene extends Phaser.Scene implements TransitionPort {
  private overlay: Phaser.GameObjects.Rectangle | null = null;
  private bar: Phaser.GameObjects.Graphics | null = null;
  private tween: Phaser.Tweens.Tween | null = null;
  private settle: (() => void) | null = null;
  private alphaValue = 1;
  private progress = 0;

  constructor(private readonly deps: TransitionSceneDeps) {
    super({ key: SceneKey.TRANSITION });
  }

  create(): void {
    this.overlay = this.add.rectangle(0, 0, 1, 1, 0x000000).setOrigin(0, 0).setAlpha(this.alphaValue);
    this.bar = this.add.graphics();
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this),
    );
    this.deps.onCreate();
  }

  cover(): void {
    this.stopTween();
    this.setAlphaNow(1);
  }

  isCovered(): boolean {
    return this.tween === null && this.alphaValue >= 1;
  }

  fadeOut(): Promise<void> {
    return this.fadeTo(1);
  }

  fadeIn(): Promise<void> {
    return this.fadeTo(0);
  }

  setProgress(p: number): void {
    this.progress = Math.min(1, Math.max(0, p));
    this.drawBar();
  }

  private fadeTo(target: number): Promise<void> {
    this.stopTween();
    const overlay = this.overlay;
    const distance = Math.abs(target - this.alphaValue);
    if (overlay === null || distance === 0) {
      this.setAlphaNow(target);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.settle = resolve;
      this.tween = this.tweens.add({
        targets: overlay,
        alpha: target,
        duration: TRANSITION_FADE_MS * distance,
        ease: 'Linear',
        onUpdate: () => {
          this.alphaValue = overlay.alpha;
          this.drawBar();
        },
        onComplete: () => {
          this.tween = null;
          this.setAlphaNow(target);
          this.resolveSettle();
        },
      });
    });
  }

  /** Dừng tween đang chạy; lời hứa của nó được giải quyết ngay (người gọi tự kiểm lượt chuyển map của mình). */
  private stopTween(): void {
    if (this.tween !== null) {
      this.tween.stop();
      this.tween = null;
    }
    this.resolveSettle();
  }

  private resolveSettle(): void {
    const settle = this.settle;
    this.settle = null;
    settle?.();
  }

  private setAlphaNow(alpha: number): void {
    this.alphaValue = alpha;
    this.overlay?.setAlpha(alpha);
    this.drawBar();
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.main.setSize(width, height);
    this.overlay?.setSize(width, height);
    this.drawBar();
  }

  private drawBar(): void {
    const bar = this.bar;
    if (bar === null) return;
    bar.clear();
    if (this.alphaValue < 1 || this.tween !== null) return;
    const { width, height } = this.scale;
    const w = Math.round(width * 0.3);
    const h = Math.max(4, Math.round(height * 0.008));
    const x = Math.round((width - w) / 2);
    const y = Math.round(height * 0.72);
    bar.fillStyle(BAR_TRACK_COLOR, 1).fillRect(x, y, w, h);
    bar.fillStyle(BAR_COLOR, 1).fillRect(x, y, Math.round(w * this.progress), h);
  }
}
