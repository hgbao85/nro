// Đăng ký texture sinh bằng code vào Phaser: CanvasTexture + frame có tên + animation. Atlas thật về sau đăng ký
// đúng các key/frame này nên scene không phải đổi (ASSETS.md mục 4.5, ARCHITECTURE.md mục 18).
import type Phaser from 'phaser';
import { putPixelImage, type GeneratedTexture } from './procedural';
import type { TextureSink } from './texture-sink';

export function createPhaserTextureSink(
  textures: Phaser.Textures.TextureManager,
  anims: Phaser.Animations.AnimationManager,
): TextureSink {
  const animKeysByTexture = new Map<string, string[]>();
  return {
    has: (key) => textures.exists(key),
    add(key, texture: GeneratedTexture) {
      const { image } = texture;
      const canvasTexture = textures.createCanvas(key, image.width, image.height);
      if (canvasTexture === null) throw new Error(`Không tạo được texture "${key}"`);
      putPixelImage(canvasTexture.context, image);
      for (const f of texture.frames) canvasTexture.add(f.name, 0, f.x, f.y, f.width, f.height);
      canvasTexture.refresh();
      const animKeys: string[] = [];
      for (const a of texture.anims) {
        if (anims.exists(a.key)) anims.remove(a.key);
        anims.create({
          key: a.key,
          frames: a.frames.map((frame) => ({ key, frame })),
          frameRate: a.frameRate,
          repeat: a.repeat,
        });
        animKeys.push(a.key);
      }
      animKeysByTexture.set(key, animKeys);
    },
    remove(key) {
      for (const animKey of animKeysByTexture.get(key) ?? []) anims.remove(animKey);
      animKeysByTexture.delete(key);
      if (textures.exists(key)) textures.remove(key);
    },
  };
}
