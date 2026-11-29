// Bảng tra bộ vẽ theo tộc: lớp thân và 4 kiểu tóc (hairStyle 0..3, dùng cho cả hai dáng, D-40).
import type { Race } from '@dw/shared';
import { HAIR_STYLE_COUNT } from '@dw/shared';
import type { PixelImage } from '../pixel-image';
import { BLOOD_HAIR } from './hair-blood';
import { HUMAN_HAIR } from './hair-human';
import type { HairStyleArt } from './hair-kit';
import { SPIRIT_HAIR } from './hair-spirit';
import type { RaceFixedColors } from './paint-kit';
import { paintBloodBody } from './race-blood';
import { paintHumanBody } from './race-human';
import { paintSpiritBody } from './race-spirit';
import type { Rig } from './rig';

export type BodyPainter = (img: PixelImage, rig: Rig, fixed: RaceFixedColors) => void;

export interface RaceArt {
  readonly body: BodyPainter;
  readonly hair: readonly HairStyleArt[];
}

export const RACE_ART: Readonly<Record<Race, RaceArt>> = {
  HUMAN: { body: paintHumanBody, hair: HUMAN_HAIR },
  SPIRIT: { body: paintSpiritBody, hair: SPIRIT_HAIR },
  BLOOD: { body: paintBloodBody, hair: BLOOD_HAIR },
};

export function hairStyleArt(race: Race, hairStyle: number): HairStyleArt {
  const art = RACE_ART[race].hair[hairStyle];
  if (art === undefined || hairStyle >= HAIR_STYLE_COUNT) {
    throw new RangeError(`hairStyle ngoài 0..${HAIR_STYLE_COUNT - 1}: ${hairStyle}`);
  }
  return art;
}
