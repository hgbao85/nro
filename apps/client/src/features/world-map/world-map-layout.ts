// Bố cục tĩnh của Bản đồ thế giới (MASTER_SPEC Phần 17, C10.4): vị trí nút của từng map trong khung nhìn và các
// đường nối. Client không tải `.tmj` của map khác (NT1-20), nên đường nối được khai báo tay ở đây; unit test đối chiếu
// với portal trong từng `.tmj` (A-221). Trái/phải theo vị trí portal: portal của `dawn_village` ở mép phải dẫn sang
// `windy_meadow`, portal của `windy_meadow` ở mép trái dẫn về.
import type { MapId } from '@dw/shared';

/** Khung toạ độ của sơ đồ (đơn vị SVG); CSS giữ đúng tỉ lệ này. */
export const WORLD_MAP_VIEW = { width: 320, height: 160 } as const;

export interface WorldMapNode {
  readonly mapId: MapId;
  readonly x: number;
  readonly y: number;
}

/** Đường nối vô hướng giữa hai map có portal sang nhau. */
export interface WorldMapLink {
  readonly a: MapId;
  readonly b: MapId;
}

export const WORLD_MAP_NODES: readonly WorldMapNode[] = [
  { mapId: 'dawn_village', x: 96, y: 88 },
  { mapId: 'windy_meadow', x: 224, y: 72 },
];

export const WORLD_MAP_LINKS: readonly WorldMapLink[] = [{ a: 'dawn_village', b: 'windy_meadow' }];

/** Khoá vô hướng của một cặp map (thứ tự không quan trọng), để so tập đường nối. */
export function linkKey(from: string, to: string): string {
  return from < to ? `${from}|${to}` : `${to}|${from}`;
}

export function findWorldMapNode(mapId: string): WorldMapNode | undefined {
  return WORLD_MAP_NODES.find((n) => n.mapId === mapId);
}

export interface WorldMapSegment {
  readonly key: string;
  readonly from: WorldMapNode;
  readonly to: WorldMapNode;
}

/** Đoạn thẳng cần vẽ cho mỗi đường nối (bỏ qua đường nối trỏ tới map không có nút). */
export function worldMapSegments(): WorldMapSegment[] {
  const segments: WorldMapSegment[] = [];
  for (const link of WORLD_MAP_LINKS) {
    const from = findWorldMapNode(link.a);
    const to = findWorldMapNode(link.b);
    if (from !== undefined && to !== undefined) segments.push({ key: linkKey(link.a, link.b), from, to });
  }
  return segments;
}

/** Vị trí nút theo phần trăm khung nhìn, cho `left`/`top` của nhãn HTML phủ trên SVG. */
export function nodePercent(node: WorldMapNode): { left: string; top: string } {
  return {
    left: `${(node.x / WORLD_MAP_VIEW.width) * 100}%`,
    top: `${(node.y / WORLD_MAP_VIEW.height) * 100}%`,
  };
}
