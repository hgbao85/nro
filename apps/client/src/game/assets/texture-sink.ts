// Nơi nhận texture đã sinh. Bản Phaser ở phaser-texture-sink.ts; test dùng bản giả trong bộ nhớ. Nhờ lớp này,
// logic đếm tham chiếu/giải phóng chạy và test được trong node mà không cần Phaser.
import type { GeneratedTexture } from './procedural';

export interface TextureSink {
  has(key: string): boolean;
  /** Đăng ký texture, frame có tên và animation (`anims[].key`). */
  add(key: string, texture: GeneratedTexture): void;
  /** Gỡ texture và các animation đã đăng ký cùng nó. */
  remove(key: string): void;
}
