// Cấu hình Phaser.Game (ARCHITECTURE.md mục 6.4, A-232): canvas nội bộ = CSS × DPR với `Scale.NONE` + zoom 1/DPR;
// Phaser không xử lý input (bàn phím, cảm ứng là DOM, AR-03) và không phát âm thanh (AudioEngine riêng, hai kênh gain);
// `smoothStep: false` vì bước cố định 50 ms của prediction dùng `performance.now()` riêng. Không dùng `fps.limit` của
// Phaser (bỏ phần thời gian dư sau mỗi khung vẽ: màn 75–100 Hz chỉ vẽ nửa tần số, 144 Hz chỉ 48 khung/giây); nhịp vẽ do
// FramePacer quyết định, gắn vào `game.step` trong `postBoot` (trước khi vòng lặp rAF bắt đầu) (A-271).
import Phaser from 'phaser';
import { FramePacer, installFramePacer } from './frame-pacer';
import type { ViewportSize } from './game-types';
import { canvasSizeFor, clampDpr } from './viewport';

export const GAME_BACKGROUND_COLOR = '#14121c';

export function buildPhaserConfig(
  host: HTMLElement,
  viewport: ViewportSize,
  scenes: Phaser.Scene[],
): Phaser.Types.Core.GameConfig {
  const { width, height } = canvasSizeFor(viewport);
  return {
    type: Phaser.AUTO,
    parent: host,
    backgroundColor: GAME_BACKGROUND_COLOR,
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    disableContextMenu: true,
    banner: false,
    scale: { mode: Phaser.Scale.NONE, width, height, zoom: 1 / clampDpr(viewport.dpr) },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    fps: { target: 60, smoothStep: false },
    callbacks: { postBoot: (game) => installFramePacer(game, new FramePacer()) },
    scene: scenes,
  };
}
