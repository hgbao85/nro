// windy_meadow — Đồng Cỏ Gió (MASTER_SPEC.md Phần 5.2): 140×24 ô. Nền phẳng liền từ mép trái tới cột 91
// (≈ 2900 px chạy thẳng, đủ cho phép đo tốc độ 10 s của QA), các cụm platform một chiều 2–4 tầng cách nhau 3 ô
// (đỉnh nhảy 106 px), đồi bậc thang ở phía phải với một hố (rơi khỏi đáy map → về spawn default), vùng `safe`
// quanh cổng `to_dawn_village` ở mép trái, phần còn lại là vùng `combat`.
import { ThemeTile as T } from '../../../src/map/tileset-layout';
import { inRanges, rowOnSurface, scatterOnSurface } from './decor-scatter';
import type { DecorSpec, MapDesign } from './map-design';
import { surfaceFromSegments } from './map-design';

const W = 140;
const H = 24;
const SAFE_TO_COL = 19; // vùng safe: cột 0..19 (0..640 px)

const surface = surfaceFromSegments(W, [
  [0, 91, 20], // mặt đất chính y = 640 px
  [92, 97, 19], // đồi: mỗi bậc cao 1–2 ô
  [98, 103, 18],
  [104, 109, 16],
  [110, 113, 17],
  [114, 116, null], // hố rộng 3 ô (96 px), nhảy qua được hoặc đi trên platform hàng 15
  [117, 124, 18],
  [125, 131, 19],
  [132, 139, 20],
]);

const decor: DecorSpec[] = [
  { kind: 'tree', col: 15 },
  { kind: 'rock', col: 28 },
  { kind: 'tree', col: 34 },
  { kind: 'rock', col: 45 },
  { kind: 'tree', col: 53 },
  { kind: 'rock', col: 61 },
  { kind: 'tree', col: 73 },
  { kind: 'rock', col: 86 },
  { kind: 'tree', col: 95 },
  { kind: 'rock', col: 106 },
  { kind: 'tree', col: 120 },
  { kind: 'rock', col: 129 },
  { kind: 'tree', col: 135 },
];

const fence = rowOnSurface(surface, SAFE_TO_COL - 2, SAFE_TO_COL, T.FENCE); // hàng rào đánh dấu mép vùng safe
const bushes = scatterOnSurface(surface, {
  salt: 7,
  table: [[T.BUSH, 10]],
  skip: (col) => col <= SAFE_TO_COL,
});
const backCols = new Set([...fence, ...bushes].map((p) => p.col));

export const WINDY_MEADOW: MapDesign = {
  mapId: 'windy_meadow',
  widthTiles: W,
  heightTiles: H,
  properties: {
    displayName: 'Đồng Cỏ Gió',
    bgTheme: 'meadow',
    parallaxFar: 'bg_meadow_far',
    parallaxNear: 'bg_meadow_near',
    music: 'bgm_meadow',
    version: 1,
  },
  surface,
  paved: [[2, 12]], // lối đất nện trước cổng
  platforms: [
    // Cụm 1: cầu thang 4 tầng
    { row: 17, from: 22, to: 27 },
    { row: 14, from: 26, to: 32 },
    { row: 11, from: 31, to: 37 },
    { row: 8, from: 36, to: 41 },
    // Cụm 2: hai chân, một cầu dài và một đài trên cùng
    { row: 17, from: 50, to: 55 },
    { row: 14, from: 54, to: 65 },
    { row: 17, from: 64, to: 69 },
    { row: 11, from: 58, to: 61 },
    // Cụm 3
    { row: 17, from: 78, to: 83 },
    { row: 14, from: 82, to: 88 },
    // Trên đồi
    { row: 13, from: 101, to: 106 },
    { row: 10, from: 105, to: 110 },
    { row: 15, from: 114, to: 116 }, // bắc qua hố
    { row: 16, from: 126, to: 131 },
  ],
  backDecor: [...fence, ...bushes],
  frontDecor: scatterOnSurface(surface, {
    salt: 31,
    table: [
      [T.GRASS_TUFT, 30],
      [T.FLOWERS, 40],
      [T.PEBBLES, 44],
    ],
    skip: (col) => backCols.has(col) || inRanges(col, [[0, 12]]),
  }),
  spawns: [
    { name: 'default', col: 10, facing: 'right' },
    { name: 'from_dawn_village', col: 6, facing: 'right' },
  ],
  portals: [
    { name: 'to_dawn_village', col: 0, targetMap: 'dawn_village', targetSpawn: 'from_windy_meadow', minLevel: 1 },
  ],
  zones: [
    { name: 'gate_safe', type: 'safe', fromCol: 0, toCol: SAFE_TO_COL },
    { name: 'meadow_combat', type: 'combat', fromCol: SAFE_TO_COL + 1, toCol: W - 1 },
  ],
  decor,
};
