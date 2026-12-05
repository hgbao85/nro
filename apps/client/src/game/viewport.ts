// Kích thước canvas theo viewport CSS và DPR (ARCHITECTURE.md mục 6.4, 18): `Phaser.Scale.NONE`, canvas nội bộ
// = round(CSS × DPR), zoom hiển thị 1/DPR. Phần tính thuần test được trong node; adapter chỉ gọi ScaleManager.
import { DPR_MAX } from './game-constants';
import type { ViewportSize } from './game-types';

export interface CanvasSize {
  width: number;
  height: number;
}

/** DPR dùng cho canvas: min(devicePixelRatio || 1, DPR_MAX); giá trị không hợp lệ → 1. */
export function clampDpr(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.min(raw, DPR_MAX);
}

/** Kích thước pixel thiết bị của canvas (tối thiểu 1 × 1). */
export function canvasSizeFor(vp: ViewportSize): CanvasSize {
  const dpr = clampDpr(vp.dpr);
  return {
    width: Math.max(1, Math.round(vp.cssWidth * dpr)),
    height: Math.max(1, Math.round(vp.cssHeight * dpr)),
  };
}

/** Phần của `Phaser.Game` mà adapter cần (kiểu cấu trúc để test không phải nạp Phaser). */
export interface ScalableGame {
  readonly scale: {
    resize(width: number, height: number): unknown;
    setZoom(zoom: number): unknown;
  };
}

/** Áp viewport mới (resize, xoay màn hình, đổi DPR khi kéo cửa sổ sang màn khác). */
export function applyViewport(game: ScalableGame, vp: ViewportSize): void {
  const { width, height } = canvasSizeFor(vp);
  game.scale.resize(width, height);
  game.scale.setZoom(1 / clampDpr(vp.dpr));
}
