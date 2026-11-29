// Điểm vào của bộ sinh texture procedural GĐ1 (ASSETS.md mục 4, AS-001..AS-004). Thuần TS, KHÔNG import Phaser:
// React (preview màn tạo nhân vật, nền màn đăng nhập) import từ đây; phần đăng ký vào Phaser nằm ở
// game/assets/phaser-texture-sink.ts và game/assets/game-texture-services.ts.
export {
  ANIM_STATES,
  ART_SCALE,
  charAnimKey,
  charFrameName,
  charLayerKeys,
  characterTextureKey,
  charTextureKey,
  type AnimStateName,
  type CharacterLayerKeys,
  type CharacterTextureKey,
  type MapTextureKey,
  type MapTheme,
  type ParallaxLayer,
} from '../texture-keys';
export { createImage, type PixelImage, type Rgba } from './pixel-image';
export type { AnimSpec, FrameRect, GeneratedTexture } from './generated-texture';
export { pixelImageToCanvas, putPixelImage, type PixelContext } from './canvas-glue';
export { generateMapTexture, renderDecor, renderParallax } from './map-texture-generators';
export { renderCollisionTileset, renderThemeTileset } from './tiles/tileset';
export { CharacterSheetFactory, renderCharacterSheet, sharedCharacterFactory } from './character/character-factory';
export {
  CHARACTER_FRAME_GAP,
  CHARACTER_FRAME_SIZE,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_WIDTH,
  characterAnims,
  characterFrames,
  PHASE1_CHARACTER_ANIMS,
  type CharacterAnimDef,
} from './character/sheet-layout';
export {
  characterPreviewFrame,
  drawCharacterPreview,
  previewAnimInfo,
  PREVIEW_DEFAULT_SCALE,
  type CharacterPreviewOptions,
  type PreviewAnim,
  type PreviewCanvas,
} from './character/preview';
