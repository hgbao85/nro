// Preview nhân vật cho màn tạo nhân vật (React, MASTER_SPEC.md Phần 4.5): dùng CHUNG bộ sinh với trong game nên
// cùng tộc + ngoại hình cho cùng texture key và cùng pixel. Không import Phaser.
import type { Appearance, Race } from '@dw/shared';
import { characterTextureKey, type AnimStateName } from '../../texture-keys';
import { putPixelImage, type PixelContext } from '../canvas-glue';
import { cropImage, scaleNearest, type PixelImage } from '../pixel-image';
import { sharedCharacterFactory } from './character-factory';
import { CHARACTER_FRAME_SIZE, characterAnimDef, characterFrameRect, type CharacterAnimDef } from './sheet-layout';

export type PreviewAnim = 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'FALL';

export interface CharacterPreviewOptions {
  readonly anim?: PreviewAnim;
  readonly frame?: number; // chỉ số frame, quấn vòng theo số frame của animation
  readonly scale?: number; // số nguyên ≥ 1, mặc định PREVIEW_DEFAULT_SCALE
}

/** Phần tối thiểu của HTMLCanvasElement mà preview dùng. */
export interface PreviewCanvas {
  width: number;
  height: number;
  getContext(contextId: '2d'): PixelContext | null;
}

export const PREVIEW_DEFAULT_SCALE = 4;
const SHEET_CACHE_LIMIT = 6;
const sheetCache = new Map<string, PixelImage>(); // key texture → sheet đã phối màu (LRU nhỏ)

function previewSheet(race: Race, appearance: Appearance): PixelImage {
  const key = characterTextureKey(race, appearance);
  const hit = sheetCache.get(key);
  if (hit !== undefined) {
    sheetCache.delete(key);
    sheetCache.set(key, hit);
    return hit;
  }
  const sheet = sharedCharacterFactory.composeSheet(race, appearance);
  sheetCache.set(key, sheet);
  if (sheetCache.size > SHEET_CACHE_LIMIT) {
    const oldest = sheetCache.keys().next().value;
    if (oldest !== undefined) sheetCache.delete(oldest);
  }
  return sheet;
}

const PREVIEW_STATE: Readonly<Record<PreviewAnim, AnimStateName>> = {
  IDLE: 'idle',
  WALK: 'walk',
  RUN: 'run',
  JUMP: 'jump',
  FALL: 'fall',
};

function stateOf(anim: PreviewAnim): AnimStateName {
  return PREVIEW_STATE[anim];
}

/** Số frame, FPS, có lặp hay không — để React tự chạy vòng animation của preview. */
export function previewAnimInfo(anim: PreviewAnim): CharacterAnimDef {
  return characterAnimDef(stateOf(anim));
}

/** Frame 32×32 (chưa phóng) của preview. */
export function characterPreviewFrame(
  race: Race,
  appearance: Appearance,
  anim: PreviewAnim = 'IDLE',
  frame = 0,
): PixelImage {
  const def = previewAnimInfo(anim);
  const index = ((Math.trunc(frame) % def.frames) + def.frames) % def.frames;
  const rect = characterFrameRect(def.state, index);
  return cropImage(previewSheet(race, appearance), rect.x, rect.y, rect.width, rect.height);
}

/**
 * Vẽ một frame nhân vật lên canvas, phóng nearest-neighbour `scale` lần; canvas được đặt kích thước
 * 32·scale × 32·scale. Đổi tộc/giới tính/tóc/màu thì gọi lại (lớp đã sinh được giữ nên chỉ tốn bước phối màu).
 */
export function drawCharacterPreview(
  canvas: PreviewCanvas,
  race: Race,
  appearance: Appearance,
  opts: CharacterPreviewOptions = {},
): void {
  const scale = Math.max(1, Math.floor(opts.scale ?? PREVIEW_DEFAULT_SCALE));
  const img = scaleNearest(characterPreviewFrame(race, appearance, opts.anim ?? 'IDLE', opts.frame ?? 0), scale);
  const size = CHARACTER_FRAME_SIZE * scale;
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return;
  putPixelImage(ctx, img);
}
