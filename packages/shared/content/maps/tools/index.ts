// Bộ sinh tất định cho các file .tmj trong content/maps (xem README.md cùng thư mục).
import { DAWN_VILLAGE } from './dawn-village';
import type { MapDesign } from './map-design';
import { paintLayers } from './terrain';
import { buildTiledMap, serializeTiledMap } from './tmj-writer';
import { WINDY_MEADOW } from './windy-meadow';

export const MAP_DESIGNS: readonly MapDesign[] = [DAWN_VILLAGE, WINDY_MEADOW];

export interface GeneratedMapFile {
  readonly mapId: string;
  readonly fileName: string;
  readonly content: string;
}

export function generateMapFile(design: MapDesign): GeneratedMapFile {
  const json = buildTiledMap(design, paintLayers(design));
  return { mapId: design.mapId, fileName: `${design.mapId}.tmj`, content: serializeTiledMap(json, design.widthTiles) };
}

export function generateMapFiles(): GeneratedMapFile[] {
  return MAP_DESIGNS.map(generateMapFile);
}
