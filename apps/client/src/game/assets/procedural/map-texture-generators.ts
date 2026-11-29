// Bộ sinh theo key cho mọi texture không phải nhân vật (tileset, nền, decor, hiệu ứng). Gọi khi cần (map nào cần
// key nào nằm ở map-asset-manifest.ts); không có trạng thái, cùng key luôn ra cùng byte.
import type { DecorKind } from '@dw/shared';
import type { MapTextureKey, MapTheme, ParallaxLayer } from '../texture-keys';
import { renderDecorHouse } from './decor/decor-house';
import { renderDecorRock, renderDecorSign } from './decor/decor-small';
import { renderDecorTree } from './decor/decor-tree';
import { renderPortalSheet } from './decor/fx-portal';
import type { GeneratedTexture } from './generated-texture';
import { renderMeadowFar, renderVillageFar } from './parallax/parallax-far';
import { renderMeadowNear, renderVillageNear } from './parallax/parallax-near';
import type { PixelImage } from './pixel-image';
import { renderCollisionTileset, renderThemeTileset } from './tiles/tileset';

const single = (image: PixelImage): GeneratedTexture => ({ image, frames: [], anims: [] });

const PARALLAX: Readonly<Record<MapTheme, Readonly<Record<ParallaxLayer, () => PixelImage>>>> = {
  village: { far: renderVillageFar, near: renderVillageNear },
  meadow: { far: renderMeadowFar, near: renderMeadowNear },
};

const DECOR: Readonly<Record<DecorKind, () => PixelImage>> = {
  tree: renderDecorTree,
  house: renderDecorHouse,
  sign: renderDecorSign,
  rock: renderDecorRock,
};

export function renderParallax(theme: MapTheme, layer: ParallaxLayer): PixelImage {
  return PARALLAX[theme][layer]();
}

export function renderDecor(kind: DecorKind): PixelImage {
  return DECOR[kind]();
}

const GENERATORS: Readonly<Record<MapTextureKey, () => GeneratedTexture>> = {
  tiles_collision: () => single(renderCollisionTileset()),
  tiles_village: () => single(renderThemeTileset('village')),
  tiles_meadow: () => single(renderThemeTileset('meadow')),
  bg_village_far: () => single(renderParallax('village', 'far')),
  bg_village_near: () => single(renderParallax('village', 'near')),
  bg_meadow_far: () => single(renderParallax('meadow', 'far')),
  bg_meadow_near: () => single(renderParallax('meadow', 'near')),
  decor_tree: () => single(renderDecor('tree')),
  decor_house: () => single(renderDecor('house')),
  decor_sign: () => single(renderDecor('sign')),
  decor_rock: () => single(renderDecor('rock')),
  fx_portal: renderPortalSheet,
};

export function generateMapTexture(key: MapTextureKey): GeneratedTexture {
  return GENERATORS[key]();
}
