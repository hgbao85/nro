// Parse một file .tmj (đã JSON.parse) thành ParsedMap; gom mọi lỗi cấu trúc thay vì dừng ở lỗi đầu tiên.
// Kiểm ngữ nghĩa (spawn, portal, liên map) nằm ở validate-map.ts.
import { TILE_SIZE } from '../constants/game';
import type { MapIssue } from './map-issues';
import { MapIssueCode, MapIssueList } from './map-issues';
import { readMapProperties } from './map-properties';
import type { ParsedMap } from './map-types';
import { readObjectLayers } from './read-object-layers';
import { readTileLayers } from './read-tile-layers';
import { checkTilesets } from './read-tilesets';
import type { TiledMap } from './tiled-types';
import { TiledMapSchema } from './tiled-types';

export type MapParseResult =
  { readonly ok: true; readonly map: ParsedMap } | { readonly ok: false; readonly issues: readonly MapIssue[] };

const MAX_FORMAT_ISSUES = 10;

function checkHeader(tiled: TiledMap, issues: MapIssueList): void {
  if (tiled.orientation !== 'orthogonal') {
    issues.add(MapIssueCode.MAP_UNSUPPORTED, 'map', `orientation phải là orthogonal, đang là ${tiled.orientation}`);
  }
  if (tiled.infinite) issues.add(MapIssueCode.MAP_UNSUPPORTED, 'map', 'không hỗ trợ map vô hạn (infinite)');
  if (tiled.tilewidth !== TILE_SIZE || tiled.tileheight !== TILE_SIZE) {
    issues.add(
      MapIssueCode.MAP_UNSUPPORTED,
      'map',
      `ô phải ${TILE_SIZE}×${TILE_SIZE} px, đang là ${tiled.tilewidth}×${tiled.tileheight}`,
    );
  }
}

export function parseTiledMap(mapId: string, json: unknown): MapParseResult {
  const issues = new MapIssueList(mapId);
  const shape = TiledMapSchema.safeParse(json);
  if (!shape.success) {
    for (const e of shape.error.issues.slice(0, MAX_FORMAT_ISSUES)) {
      const path = e.path.length > 0 ? e.path.join('.') : '(gốc)';
      issues.add(MapIssueCode.TILED_FORMAT, 'map', `không đúng định dạng Tiled JSON ở ${path}: ${e.message}`);
    }
    return { ok: false, issues: issues.items };
  }
  const tiled = shape.data;
  checkHeader(tiled, issues);
  const properties = readMapProperties(tiled.properties, issues);
  checkTilesets(tiled.tilesets, properties?.bgTheme, issues);
  const collision = readTileLayers(tiled, issues);
  const objects = readObjectLayers(tiled, issues);

  if (!issues.empty || properties === undefined || collision === undefined) return { ok: false, issues: issues.items };
  return {
    ok: true,
    map: {
      mapId,
      widthTiles: tiled.width,
      heightTiles: tiled.height,
      tileSize: TILE_SIZE,
      widthPx: tiled.width * TILE_SIZE,
      heightPx: tiled.height * TILE_SIZE,
      properties,
      collision,
      ...objects,
    },
  };
}
