// Ghép và phối màu nhân vật, sinh lười (D-40, ASSETS.md mục 4.4): lớp của một bộ (tộc, giới tính, kiểu tóc) chỉ
// sinh lần đầu có texture phối màu cần tới rồi giữ theo key; không sinh trước tổ hợp nào lúc khởi động.
import type { Appearance, Gender, Race } from '@dw/shared';
import { charLayerKeys, characterTextureKey } from '../../texture-keys';
import type { GeneratedTexture } from '../generated-texture';
import { addSelectiveOutline } from '../outline';
import { applySwap, buildSwapTable } from '../palette-swap';
import { blit, createImage, type PixelImage } from '../pixel-image';
import { renderCharacterLayer, type CharacterLayerKind } from './character-layers';
import { characterOutlinePicker } from './character-outline';
import { CHARACTER_SHEET_HEIGHT, CHARACTER_SHEET_WIDTH, characterAnims, characterFrames } from './sheet-layout';

export class CharacterSheetFactory {
  private readonly layers = new Map<string, PixelImage>();

  /** Key các lớp đã sinh (theo thứ tự sinh). */
  generatedLayerKeys(): string[] {
    return [...this.layers.keys()];
  }

  /** Lớp vẽ bằng màu khoá; sinh lần đầu được hỏi tới rồi giữ theo key. */
  layer(race: Race, gender: Gender, hairStyle: number, kind: CharacterLayerKind): PixelImage {
    const key = charLayerKeys(race, gender, hairStyle)[kind];
    let img = this.layers.get(key);
    if (img === undefined) {
      img = renderCharacterLayer(race, gender, kind, hairStyle);
      this.layers.set(key, img);
    }
    return img;
  }

  /** Sheet đã ghép 3 lớp (tóc sau → thân → tóc trước), thêm viền chọn lọc từng frame (D-48) và phối màu theo tộc. */
  composeSheet(race: Race, appearance: Appearance): PixelImage {
    const { gender, hairStyle } = appearance;
    const out = createImage(CHARACTER_SHEET_WIDTH, CHARACTER_SHEET_HEIGHT);
    blit(out, this.layer(race, gender, hairStyle, 'hairBack'), 0, 0);
    blit(out, this.layer(race, gender, hairStyle, 'body'), 0, 0);
    blit(out, this.layer(race, gender, hairStyle, 'hairFront'), 0, 0);
    const pick = characterOutlinePicker(race, appearance);
    for (const f of characterFrames()) addSelectiveOutline(out, f, pick);
    applySwap(out, buildSwapTable(race, appearance));
    return out;
  }

  /** Texture `char_{race}_h{n}_c{n}_o{n}_g{g}` kèm frame `{state}_{i}` và animation `{key}_{state}`. */
  texture(race: Race, appearance: Appearance): GeneratedTexture {
    return {
      image: this.composeSheet(race, appearance),
      frames: characterFrames(),
      anims: characterAnims(characterTextureKey(race, appearance)),
    };
  }
}

/** Bộ sinh dùng chung (preview React và Phaser) — rỗng cho tới lần đầu có nhân vật cần hiển thị. */
export const sharedCharacterFactory = new CharacterSheetFactory();

/** Sheet nhân vật đã phối màu (pure, tất định). */
export function renderCharacterSheet(race: Race, appearance: Appearance): PixelImage {
  return sharedCharacterFactory.composeSheet(race, appearance);
}
