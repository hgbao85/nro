// dawn_village — Làng Bình Minh (MASTER_SPEC.md Phần 5.2): 120×20 ô, nền phẳng liền từ mép trái tới mép phải
// (đi bộ được hết map, bot tải không bị kẹt), quảng trường lát đá, chòi gỗ 2 tầng platform một chiều,
// toàn map là vùng an toàn, portal `to_windy_meadow` ở mép phải.
import { ThemeTile as T } from '../../../src/map/tileset-layout';
import { inRanges, rowOnSurface, scatterOnSurface } from './decor-scatter';
import type { DecorSpec, MapDesign } from './map-design';
import { surfaceFromSegments } from './map-design';

const W = 120;
const H = 20;
const GROUND_ROW = 16; // mặt đất y = 512 px
const PLAZA: readonly [number, number] = [46, 73];

const surface = surfaceFromSegments(W, [[0, W - 1, GROUND_ROW]]);

const decor: DecorSpec[] = [
  { kind: 'tree', col: 3 },
  { kind: 'sign', col: 16 }, // biển chỉ đường cạnh spawn default
  { kind: 'house', col: 22 },
  { kind: 'tree', col: 33 },
  { kind: 'house', col: 40 },
  { kind: 'tree', col: 47 },
  { kind: 'sign', col: 52 }, // biển ở quảng trường
  { kind: 'house', col: 70 },
  { kind: 'tree', col: 77 },
  { kind: 'house', col: 84 },
  { kind: 'tree', col: 96 },
  { kind: 'house', col: 102 },
  { kind: 'tree', col: 108 },
  { kind: 'sign', col: 115 }, // biển chỉ hướng cổng sang Đồng Cỏ Gió
];

/** Hàng rào hai bên mỗi ngôi nhà (nhà rộng 6 ô quanh cột đặt). */
const fences = decor
  .filter((d) => d.kind === 'house')
  .flatMap((d) => [
    ...rowOnSurface(surface, d.col - 5, d.col - 4, T.FENCE),
    ...rowOnSurface(surface, d.col + 4, d.col + 5, T.FENCE),
  ]);
const fenceCols = new Set(fences.map((f) => f.col));
const bushes = scatterOnSurface(surface, {
  salt: 11,
  table: [[T.BUSH, 12]],
  skip: (col) => fenceCols.has(col) || inRanges(col, [PLAZA, [114, 119]]),
});
const backCols = new Set([...fences, ...bushes].map((p) => p.col));

export const DAWN_VILLAGE: MapDesign = {
  mapId: 'dawn_village',
  widthTiles: W,
  heightTiles: H,
  properties: {
    displayName: 'Làng Bình Minh',
    bgTheme: 'village',
    parallaxFar: 'bg_village_far',
    parallaxNear: 'bg_village_near',
    music: 'bgm_village',
    version: 1,
  },
  surface,
  paved: [PLAZA],
  platforms: [
    { row: 13, from: 26, to: 31 }, // giàn gỗ cạnh nhà
    { row: 13, from: 55, to: 60 }, // chòi canh tầng 1 (cao 3 ô so với mặt đất)
    { row: 10, from: 58, to: 63 }, // chòi canh tầng 2 (cao 3 ô so với tầng 1)
    { row: 13, from: 88, to: 93 }, // giàn phơi
  ],
  backDecor: [...fences, ...bushes],
  frontDecor: scatterOnSurface(surface, {
    salt: 23,
    table: [
      [T.GRASS_TUFT, 16],
      [T.FLOWERS, 25],
      [T.PEBBLES, 29],
    ],
    skip: (col) => backCols.has(col) || inRanges(col, [PLAZA, [10, 14], [110, 119]]),
  }),
  spawns: [
    { name: 'default', col: 12, facing: 'right' },
    { name: 'from_windy_meadow', col: 112, facing: 'left' },
  ],
  portals: [
    { name: 'to_windy_meadow', col: W - 2, targetMap: 'windy_meadow', targetSpawn: 'from_dawn_village', minLevel: 1 },
  ],
  zones: [{ name: 'village_safe', type: 'safe', fromCol: 0, toCol: W - 1 }],
  decor,
};
