// Sinh một lớp sheet nhân vật (`char_{race}_body_g{g}`, `char_{race}_hair_{n}_back_g{g}`,
// `char_{race}_hair_{n}_front_g{g}`) bằng màu khoá, đủ 5 animation GĐ1. Mỗi frame vẽ trong ảnh 32×32 riêng rồi
// chép vào sheet nên không lấn sang frame bên cạnh.
import type { Gender, Race } from '@dw/shared';
import { blit, createImage, type PixelImage } from '../pixel-image';
import { bodyShape } from './body-shape';
import { raceFixedColors } from './paint-kit';
import { framePose } from './poses';
import { hairStyleArt, RACE_ART } from './race-art';
import { buildRig } from './rig';
import {
  CHARACTER_FRAME_SIZE,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_WIDTH,
  characterFrameRect,
  PHASE1_CHARACTER_ANIMS,
} from './sheet-layout';

export type CharacterLayerKind = 'hairBack' | 'body' | 'hairFront';

export function renderCharacterLayer(
  race: Race,
  gender: Gender,
  kind: CharacterLayerKind,
  hairStyle: number,
): PixelImage {
  const sheet = createImage(CHARACTER_SHEET_WIDTH, CHARACTER_SHEET_HEIGHT);
  const shape = bodyShape(race, gender);
  const fixed = raceFixedColors(race);
  const hair = kind === 'body' ? undefined : hairStyleArt(race, hairStyle);
  for (const anim of PHASE1_CHARACTER_ANIMS) {
    for (let i = 0; i < anim.frames; i++) {
      const frame = createImage(CHARACTER_FRAME_SIZE, CHARACTER_FRAME_SIZE);
      const rig = buildRig(shape, framePose(anim.state, i));
      if (kind === 'body') RACE_ART[race].body(frame, rig, fixed);
      else if (kind === 'hairBack') hair?.back(frame, rig, fixed);
      else hair?.front(frame, rig, fixed);
      const rect = characterFrameRect(anim.state, i);
      blit(sheet, frame, rect.x, rect.y);
    }
  }
  return sheet;
}
