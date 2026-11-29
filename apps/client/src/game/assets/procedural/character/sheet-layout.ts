// Bố cục sprite sheet nhân vật (ASSETS.md mục 4.2–4.4): frame 32×32 pixel art, hàng = AnimId, cột = chỉ số frame
// (tối đa 6), cách nhau 2 px trong suốt. GĐ1 chỉ sinh 5 hàng đầu (idle…fall): sheet 202×168.
import { charAnimKey, charFrameName, type AnimStateName } from '../../texture-keys';
import { frameGridRect, gridSpan, type AnimSpec, type FrameRect } from '../generated-texture';

export const CHARACTER_FRAME_SIZE = 32;
export const CHARACTER_FRAME_GAP = 2;
export const CHARACTER_SHEET_COLUMNS = 6;

export interface CharacterAnimDef {
  readonly state: AnimStateName;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean; // false = phát một lần, giữ frame cuối
}

/** Bảng mục 4.3, theo đúng thứ tự AnimId 0..4. */
export const PHASE1_CHARACTER_ANIMS: readonly CharacterAnimDef[] = [
  { state: 'idle', frames: 4, fps: 6, loop: true },
  { state: 'walk', frames: 6, fps: 10, loop: true },
  { state: 'run', frames: 6, fps: 14, loop: true },
  { state: 'jump', frames: 2, fps: 10, loop: false },
  { state: 'fall', frames: 2, fps: 8, loop: true },
];

export const CHARACTER_SHEET_ROWS = PHASE1_CHARACTER_ANIMS.length;
export const CHARACTER_SHEET_WIDTH = gridSpan(CHARACTER_SHEET_COLUMNS, CHARACTER_FRAME_SIZE, CHARACTER_FRAME_GAP);
export const CHARACTER_SHEET_HEIGHT = gridSpan(CHARACTER_SHEET_ROWS, CHARACTER_FRAME_SIZE, CHARACTER_FRAME_GAP);

export function characterAnimDef(state: AnimStateName): CharacterAnimDef {
  const def = PHASE1_CHARACTER_ANIMS.find((a) => a.state === state);
  if (def === undefined) throw new RangeError(`Animation "${state}" chưa có ở GĐ1`);
  return def;
}

/** Hàng của một trạng thái trong sheet (= AnimId). */
export function characterAnimRow(state: AnimStateName): number {
  return PHASE1_CHARACTER_ANIMS.findIndex((a) => a.state === state);
}

export function characterFrameRect(state: AnimStateName, index: number): FrameRect {
  return frameGridRect(
    charFrameName(state, index),
    index,
    characterAnimRow(state),
    CHARACTER_FRAME_SIZE,
    CHARACTER_FRAME_SIZE,
    CHARACTER_FRAME_GAP,
  );
}

/** Mọi frame GĐ1 `{state}_{i}` theo thứ tự hàng rồi cột. */
export function characterFrames(): FrameRect[] {
  return PHASE1_CHARACTER_ANIMS.flatMap((a) =>
    Array.from({ length: a.frames }, (_, i) => characterFrameRect(a.state, i)),
  );
}

/** Animation Phaser `{textureKey}_{state}` cho texture đã phối màu. */
export function characterAnims(textureKey: string): AnimSpec[] {
  return PHASE1_CHARACTER_ANIMS.map((a) => ({
    key: charAnimKey(textureKey, a.state),
    frames: Array.from({ length: a.frames }, (_, i) => charFrameName(a.state, i)),
    frameRate: a.fps,
    repeat: a.loop ? -1 : 0,
  }));
}
