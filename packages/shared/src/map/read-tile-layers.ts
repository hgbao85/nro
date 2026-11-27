// Đọc 4 tile layer bắt buộc: kích thước khớp map, gid hợp lệ theo tileset, `ground` khớp `collision`.
import type { MapIssueList } from './map-issues';
import { MapIssueCode } from './map-issues';
import type { CollisionLayer } from './map-types';
import { CollisionCell, MAP_VISUAL_TILE_LAYERS, MapLayer } from './map-types';
import type { TiledLayerBase, TiledMap } from './tiled-types';
import { TiledTileLayerSchema } from './tiled-types';
import { THEME_TILE_COUNT, THEME_TILESET_FIRSTGID, TILED_GID_MASK } from './tileset-layout';

/** Tìm đúng một layer theo tên; báo thiếu hoặc trùng. */
export function findLayer(
  layers: readonly TiledLayerBase[],
  name: string,
  issues: MapIssueList,
): TiledLayerBase | undefined {
  const found = layers.filter((l) => l.name === name);
  if (found.length === 0) {
    issues.add(MapIssueCode.LAYER_MISSING, `layer "${name}"`, 'thiếu layer bắt buộc');
    return undefined;
  }
  if (found.length > 1)
    issues.add(MapIssueCode.LAYER_DUPLICATE, `layer "${name}"`, `có ${found.length} layer cùng tên`);
  return found[0];
}

/** Đọc một tile layer thành mảng gid đã bỏ bit lật; `undefined` khi layer sai (đã ghi lỗi). */
function readGids(tiled: TiledMap, name: string, issues: MapIssueList): Uint32Array | undefined {
  const base = findLayer(tiled.layers, name, issues);
  if (base === undefined) return undefined;
  const target = `layer "${name}"`;
  if (base.type !== 'tilelayer') {
    issues.add(MapIssueCode.LAYER_TYPE, target, `phải là tilelayer, đang là ${base.type}`);
    return undefined;
  }
  const parsed = TiledTileLayerSchema.safeParse(base);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    issues.add(MapIssueCode.TILED_FORMAT, target, `${first?.path.join('.') ?? ''} ${first?.message ?? ''}`.trim());
    return undefined;
  }
  const layer = parsed.data;
  if (typeof layer.data === 'string' || layer.encoding !== undefined || layer.compression !== undefined) {
    issues.add(
      MapIssueCode.LAYER_TYPE,
      target,
      'dữ liệu phải lưu dạng mảng (Tile Layer Format: CSV), không mã hoá/nén',
    );
    return undefined;
  }
  const expected = tiled.width * tiled.height;
  if (layer.width !== tiled.width || layer.height !== tiled.height || layer.data.length !== expected) {
    issues.add(
      MapIssueCode.LAYER_SIZE_MISMATCH,
      target,
      `kích thước ${layer.width}×${layer.height} (${layer.data.length} ô) không khớp map ${tiled.width}×${tiled.height} (${expected} ô)`,
    );
    return undefined;
  }
  return Uint32Array.from(layer.data, (gid) => gid & TILED_GID_MASK);
}

/** Báo ô đầu tiên vi phạm và tổng số ô vi phạm. */
function reportCells(
  issues: MapIssueList,
  code: MapIssueCode,
  target: string,
  width: number,
  bad: readonly number[],
  detail: (index: number) => string,
): void {
  const first = bad[0];
  if (first === undefined) return;
  const col = first % width;
  const row = Math.floor(first / width);
  issues.add(code, target, `${detail(first)} tại ô (cột ${col}, hàng ${row}); tổng ${bad.length} ô sai`);
}

export function readTileLayers(tiled: TiledMap, issues: MapIssueList): CollisionLayer | undefined {
  const collisionGids = readGids(tiled, MapLayer.COLLISION, issues);
  const visual = MAP_VISUAL_TILE_LAYERS.map((name) => ({ name, gids: readGids(tiled, name, issues) }));

  const badCollision: number[] = [];
  collisionGids?.forEach((gid, i) => {
    if (gid > CollisionCell.ONE_WAY) badCollision.push(i);
  });
  reportCells(issues, MapIssueCode.TILE_INVALID, `layer "${MapLayer.COLLISION}"`, tiled.width, badCollision, (i) => {
    return `chỉ được dùng ô của tiles_collision (0, 1 = rắn, 2 = platform một chiều), gặp gid ${String(collisionGids?.[i])}`;
  });

  const lastThemeGid = THEME_TILESET_FIRSTGID + THEME_TILE_COUNT - 1;
  for (const { name, gids } of visual) {
    const bad: number[] = [];
    gids?.forEach((gid, i) => {
      if (gid !== 0 && (gid < THEME_TILESET_FIRSTGID || gid > lastThemeGid)) bad.push(i);
    });
    reportCells(issues, MapIssueCode.TILE_INVALID, `layer "${name}"`, tiled.width, bad, (i) => {
      return `chỉ được dùng ô của tiles_{bgTheme} (gid ${THEME_TILESET_FIRSTGID}..${lastThemeGid}), gặp gid ${String(gids?.[i])}`;
    });
  }

  const groundGids = visual.find((v) => v.name === MapLayer.GROUND)?.gids;
  if (collisionGids !== undefined && groundGids !== undefined) {
    const mismatch: number[] = [];
    collisionGids.forEach((c, i) => {
      if ((c !== 0) !== (groundGids[i] !== 0)) mismatch.push(i);
    });
    reportCells(issues, MapIssueCode.GROUND_MISMATCH, `layer "${MapLayer.GROUND}"`, tiled.width, mismatch, (i) => {
      return collisionGids[i] === 0 ? 'có ô hiển thị ở chỗ không có collision' : 'thiếu ô hiển thị ở chỗ có collision';
    });
  }

  if (collisionGids === undefined || badCollision.length > 0) return undefined;
  return { widthTiles: tiled.width, heightTiles: tiled.height, values: Uint8Array.from(collisionGids) };
}
