// Scene khởi động (ARCHITECTURE.md mục 6.4, C5.2): GĐ1 không sinh trước texture nào (UI là CSS, texture nhân vật sinh
// lười theo D-40, texture map theo manifest khi vào map). Chỉ chạy World và Transition (Transition trên cùng, phủ kín
// sẵn) rồi tự dừng.
import Phaser from 'phaser';
import { SceneKey } from './scene-keys';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: SceneKey.BOOT });
  }

  create(): void {
    this.scene.launch(SceneKey.WORLD);
    this.scene.launch(SceneKey.TRANSITION);
    this.scene.bringToTop(SceneKey.TRANSITION);
    this.scene.stop(SceneKey.BOOT);
  }
}
