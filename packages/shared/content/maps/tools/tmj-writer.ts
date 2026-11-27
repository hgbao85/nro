// Ghép MapDesign thành Tiled JSON 1.10 (orthogonal, ô 32, tileset nhúng, A-22) và tuần tự hoá tất định.
// Khoá object xếp theo thứ tự chữ cái như Tiled ghi; mảng `data` ghi mỗi hàng ô một dòng để diff dễ đọc.
import { TILE_SIZE } from '../../../src/constants/game';
import { MapLayer } from '../../../src/map/map-types';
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
} from '../../../src/map/tileset-layout';
import type { MapDesign } from './map-design';
import { requireSurface, type PaintedLayers, type TileGrid } from './terrain';

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };
type Prop = { name: string; type: 'string' | 'int'; value: string | number };

const TILED_VERSION = '1.10.2';
const PORTAL_W_TILES = 2;
const PORTAL_H_TILES = 3;

function props(list: readonly Prop[]): Json {
  return [...list]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ name: p.name, type: p.type, value: p.value }));
}

function tileset(name: string, firstgid: number, tilecount: number, columns: number): Json {
  const size = tilesetImageSize(columns, tilecount);
  return {
    columns,
    firstgid,
    image: tilesetImagePath(name),
    imageheight: size.height,
    imagewidth: size.width,
    margin: TILESET_MARGIN,
    name,
    spacing: TILESET_SPACING,
    tilecount,
    tileheight: TILE_SIZE,
    tilewidth: TILE_SIZE,
  };
}

function tileLayer(id: number, name: string, grid: TileGrid, visible: boolean): Json {
  const opacity = name === MapLayer.COLLISION ? 0.5 : 1;
  return {
    data: grid.data,
    height: grid.height,
    id,
    name,
    opacity,
    type: 'tilelayer',
    visible,
    width: grid.width,
    x: 0,
    y: 0,
  };
}

interface ObjectDraft {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly point?: boolean;
  readonly props: readonly Prop[];
}

class ObjectIds {
  next = 1;
}

function objectGroup(id: number, name: string, drafts: readonly ObjectDraft[], ids: ObjectIds): Json {
  const objects = drafts.map((d) => {
    const base: Record<string, Json> = { height: d.height ?? 0, id: ids.next++, name: d.name };
    if (d.point === true) base.point = true;
    if (d.props.length > 0) base.properties = props(d.props);
    return { ...base, rotation: 0, type: '', visible: true, width: d.width ?? 0, x: d.x, y: d.y };
  });
  return { draworder: 'topdown', id, name, objects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 };
}

function centerX(col: number): number {
  return col * TILE_SIZE + TILE_SIZE / 2;
}

function objectDrafts(design: MapDesign): Record<'spawns' | 'portals' | 'zones' | 'decor', ObjectDraft[]> {
  const heightPx = design.heightTiles * TILE_SIZE;
  return {
    spawns: design.spawns.map((s) => ({
      name: s.name,
      x: centerX(s.col),
      y: requireSurface(design, s.col, `spawn ${s.name}`) * TILE_SIZE,
      point: true,
      props: [{ name: 'facing', type: 'string', value: s.facing }],
    })),
    portals: design.portals.map((p) => {
      const top = requireSurface(design, p.col, `portal ${p.name}`);
      return {
        name: p.name,
        x: p.col * TILE_SIZE,
        y: (top - PORTAL_H_TILES) * TILE_SIZE,
        width: PORTAL_W_TILES * TILE_SIZE,
        height: PORTAL_H_TILES * TILE_SIZE,
        props: [
          { name: 'targetMap', type: 'string', value: p.targetMap },
          { name: 'targetSpawn', type: 'string', value: p.targetSpawn },
          { name: 'minLevel', type: 'int', value: p.minLevel },
        ],
      };
    }),
    zones: design.zones.map((z) => ({
      name: z.name,
      x: z.fromCol * TILE_SIZE,
      y: 0,
      width: (z.toCol - z.fromCol + 1) * TILE_SIZE,
      height: heightPx,
      props: [{ name: 'type', type: 'string', value: z.type }],
    })),
    decor: design.decor.map((d) => ({
      name: '',
      x: centerX(d.col),
      y: requireSurface(design, d.col, `decor ${d.kind}`) * TILE_SIZE,
      point: true,
      props: [{ name: 'kind', type: 'string', value: d.kind }],
    })),
  };
}

/** Dựng object Tiled JSON; thứ tự layer từ dưới lên giống khi mở trong Tiled. */
export function buildTiledMap(design: MapDesign, layers: PaintedLayers): Json {
  const ids = new ObjectIds();
  const drafts = objectDrafts(design);
  const p = design.properties;
  const layerList: Json[] = [
    tileLayer(1, MapLayer.BACKGROUND_DECOR, layers.backgroundDecor, true),
    tileLayer(2, MapLayer.GROUND, layers.ground, true),
    objectGroup(3, MapLayer.DECOR, drafts.decor, ids),
    tileLayer(4, MapLayer.FOREGROUND_DECOR, layers.foregroundDecor, true),
    objectGroup(5, MapLayer.ZONES, drafts.zones, ids),
    objectGroup(6, MapLayer.PORTALS, drafts.portals, ids),
    objectGroup(7, MapLayer.SPAWNS, drafts.spawns, ids),
    tileLayer(8, MapLayer.COLLISION, layers.collision, false),
  ];
  return {
    compressionlevel: -1,
    height: design.heightTiles,
    infinite: false,
    layers: layerList,
    nextlayerid: layerList.length + 1,
    nextobjectid: ids.next,
    orientation: 'orthogonal',
    properties: props([
      { name: 'displayName', type: 'string', value: p.displayName.normalize('NFC') },
      { name: 'bgTheme', type: 'string', value: p.bgTheme },
      { name: 'parallaxFar', type: 'string', value: p.parallaxFar },
      { name: 'parallaxNear', type: 'string', value: p.parallaxNear },
      { name: 'music', type: 'string', value: p.music },
      { name: 'version', type: 'int', value: p.version },
    ]),
    renderorder: 'right-down',
    tiledversion: TILED_VERSION,
    tileheight: TILE_SIZE,
    tilesets: [
      tileset(COLLISION_TILESET_NAME, COLLISION_TILESET_FIRSTGID, COLLISION_TILE_COUNT, COLLISION_TILESET_COLUMNS),
      tileset(themeTilesetName(p.bgTheme), THEME_TILESET_FIRSTGID, THEME_TILE_COUNT, THEME_TILESET_COLUMNS),
    ],
    tilewidth: TILE_SIZE,
    type: 'map',
    version: '1.10',
    width: design.widthTiles,
  };
}

/** JSON 2 dấu cách, LF, kết thúc bằng xuống dòng; mỗi hàng ô của `data` một dòng. */
export function serializeTiledMap(map: Json, widthTiles: number): string {
  const blocks: number[][] = [];
  const text = JSON.stringify(
    map,
    (key: string, value: unknown) => {
      if (key === 'data' && Array.isArray(value)) {
        blocks.push(value as number[]);
        return `@@DATA${blocks.length - 1}@@`;
      }
      return value;
    },
    2,
  );
  const expanded = text.replace(/^( *)"data": "@@DATA(\d+)@@"/gm, (_m, indent: string, index: string) => {
    const data = blocks[Number(index)] ?? [];
    const rows: string[] = [];
    for (let i = 0; i < data.length; i += widthTiles)
      rows.push(`${indent}  ${data.slice(i, i + widthTiles).join(',')}`);
    return `${indent}"data": [\n${rows.join(',\n')}\n${indent}]`;
  });
  return `${expanded}\n`;
}
