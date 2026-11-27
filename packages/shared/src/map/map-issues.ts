// Lỗi validate map (P1-11). Mọi thông điệp có dạng "[mapId] đối tượng: chi tiết" để biết ngay map và object cần sửa.

export const MapIssueCode = {
  TILED_FORMAT: 'TILED_FORMAT', // JSON không đúng dạng map Tiled
  MAP_UNSUPPORTED: 'MAP_UNSUPPORTED', // orientation, infinite, kích thước ô
  TILESET_INVALID: 'TILESET_INVALID', // thứ tự, firstgid, nhúng, bố cục ảnh
  LAYER_MISSING: 'LAYER_MISSING',
  LAYER_DUPLICATE: 'LAYER_DUPLICATE',
  LAYER_TYPE: 'LAYER_TYPE', // sai loại layer (tilelayer/objectgroup) hoặc mã hoá dữ liệu không hỗ trợ
  LAYER_SIZE_MISMATCH: 'LAYER_SIZE_MISMATCH',
  TILE_INVALID: 'TILE_INVALID', // gid không thuộc tileset được phép của layer
  GROUND_MISMATCH: 'GROUND_MISMATCH', // layer ground không khớp collision (ASSETS.md mục 4.8)
  PROPERTY_MISSING: 'PROPERTY_MISSING',
  PROPERTY_TYPE: 'PROPERTY_TYPE',
  PROPERTY_VALUE: 'PROPERTY_VALUE',
  OBJECT_SHAPE: 'OBJECT_SHAPE', // point/rectangle sai loại, kích thước, xoay
  OBJECT_LABEL: 'OBJECT_LABEL', // thiếu tên hoặc trùng tên/id
  OBJECT_OUT_OF_BOUNDS: 'OBJECT_OUT_OF_BOUNDS',
  SPAWN_DEFAULT_MISSING: 'SPAWN_DEFAULT_MISSING',
  SPAWN_IN_SOLID: 'SPAWN_IN_SOLID',
  SPAWN_NOT_ON_GROUND: 'SPAWN_NOT_ON_GROUND',
  SPAWN_ON_PORTAL: 'SPAWN_ON_PORTAL',
  PORTAL_TARGET_MAP: 'PORTAL_TARGET_MAP',
  PORTAL_TARGET_SPAWN: 'PORTAL_TARGET_SPAWN',
  REGISTRY_MISMATCH: 'REGISTRY_MISMATCH', // bộ map nạp vào không khớp MAP_IDS
} as const;
export type MapIssueCode = (typeof MapIssueCode)[keyof typeof MapIssueCode];

export interface MapIssue {
  readonly code: MapIssueCode;
  readonly mapId: string;
  /** Đối tượng bị lỗi, ví dụ `portal "to_windy_meadow"`, `layer "ground"`, `property "music"`. */
  readonly target: string;
  readonly message: string;
}

/** Gom lỗi của một map. */
export class MapIssueList {
  readonly items: MapIssue[] = [];

  constructor(readonly mapId: string) {}

  add(code: MapIssueCode, target: string, detail: string): void {
    this.items.push({ code, mapId: this.mapId, target, message: `[${this.mapId}] ${target}: ${detail}` });
  }

  get empty(): boolean {
    return this.items.length === 0;
  }
}

/** Ném ra khi bộ map không hợp lệ; server bắt lỗi này lúc khởi động và dừng (ARCHITECTURE.md mục 5). */
export class MapValidationError extends Error {
  constructor(readonly issues: readonly MapIssue[]) {
    super(`Bản đồ không hợp lệ (${issues.length} lỗi):\n${issues.map((i) => `- ${i.message}`).join('\n')}`);
    this.name = 'MapValidationError';
  }
}

/** Nhãn của một object trong thông điệp lỗi: theo tên, hoặc theo id khi object không có tên. */
export function objectLabel(kind: string, name: string, id: number): string {
  return name === '' ? `${kind} #${id}` : `${kind} "${name}"`;
}
