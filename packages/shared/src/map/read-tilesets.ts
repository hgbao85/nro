// Kiểm tileset của map: đúng 2 tileset nhúng, `tiles_collision` trước (firstgid 1), `tiles_{bgTheme}` sau (firstgid 3).
import { TILE_SIZE } from '../constants/game';
import type { MapIssueList } from './map-issues';
import { MapIssueCode } from './map-issues';
import type { TiledTileset } from './tiled-types';
import {
  COLLISION_TILE_COUNT,
  COLLISION_TILESET_COLUMNS,
  COLLISION_TILESET_FIRSTGID,
  COLLISION_TILESET_NAME,
  THEME_TILE_COUNT,
  THEME_TILESET_COLUMNS,
  THEME_TILESET_FIRSTGID,
  TILESET_MARGIN,
  TILESET_SPACING,
  themeTilesetName,
  tilesetImagePath,
  tilesetImageSize,
} from './tileset-layout';

interface ExpectedTileset {
  readonly name: string | undefined; // undefined: chưa biết bgTheme, chỉ kiểm mẫu tên
  readonly firstgid: number;
  readonly tilecount: number;
  readonly columns: number;
}

export function checkTilesets(
  tilesets: readonly TiledTileset[],
  bgTheme: string | undefined,
  issues: MapIssueList,
): void {
  const expected: readonly ExpectedTileset[] = [
    {
      name: COLLISION_TILESET_NAME,
      firstgid: COLLISION_TILESET_FIRSTGID,
      tilecount: COLLISION_TILE_COUNT,
      columns: COLLISION_TILESET_COLUMNS,
    },
    {
      name: bgTheme === undefined ? undefined : themeTilesetName(bgTheme),
      firstgid: THEME_TILESET_FIRSTGID,
      tilecount: THEME_TILE_COUNT,
      columns: THEME_TILESET_COLUMNS,
    },
  ];
  if (tilesets.length !== expected.length) {
    issues.add(
      MapIssueCode.TILESET_INVALID,
      'tilesets',
      `cần đúng ${expected.length} tileset (${COLLISION_TILESET_NAME}, tiles_{bgTheme}), đang có ${tilesets.length}`,
    );
  }
  expected.forEach((want, index) => {
    const tileset = tilesets[index];
    if (tileset !== undefined) checkOne(tileset, index, want, issues);
  });
}

function checkOne(ts: TiledTileset, index: number, want: ExpectedTileset, issues: MapIssueList): void {
  const target = `tileset "${ts.name ?? ts.source ?? `#${index}`}"`;
  const fail = (detail: string): void => issues.add(MapIssueCode.TILESET_INVALID, target, detail);
  if (ts.source !== undefined) {
    fail('phải nhúng trong .tmj, không dùng tileset ngoài (A-22)');
    return;
  }
  const nameOk = want.name === undefined ? /^tiles_[a-z0-9_]+$/.test(ts.name ?? '') : ts.name === want.name;
  if (!nameOk) {
    fail(`vị trí ${index} phải là tileset "${want.name ?? 'tiles_{bgTheme}'}" (tiles_collision đặt đầu tiên)`);
    return; // sai tileset thì các kiểm tra còn lại vô nghĩa
  }
  if (ts.firstgid !== want.firstgid) fail(`firstgid phải là ${want.firstgid}, đang là ${ts.firstgid}`);
  if (ts.tilecount !== want.tilecount) fail(`tilecount phải là ${want.tilecount}, đang là ${String(ts.tilecount)}`);
  if (ts.columns !== want.columns) fail(`columns phải là ${want.columns}, đang là ${String(ts.columns)}`);
  if (ts.tilewidth !== TILE_SIZE || ts.tileheight !== TILE_SIZE) fail(`ô phải ${TILE_SIZE}×${TILE_SIZE} px`);
  if (ts.margin !== TILESET_MARGIN || ts.spacing !== TILESET_SPACING) {
    fail(`margin/spacing phải là ${TILESET_MARGIN}/${TILESET_SPACING} (ASSETS.md mục 4.8)`);
  }
  if (ts.name !== undefined && ts.image !== tilesetImagePath(ts.name)) {
    fail(`image phải là "${tilesetImagePath(ts.name)}", đang là "${ts.image ?? ''}"`);
  }
  const size = tilesetImageSize(want.columns, want.tilecount);
  if (ts.imagewidth !== size.width || ts.imageheight !== size.height) {
    fail(`ảnh phải ${size.width}×${size.height} px, đang là ${String(ts.imagewidth)}×${String(ts.imageheight)}`);
  }
}
