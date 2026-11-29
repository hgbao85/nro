// Texture cần cho từng map (ASSETS.md mục 4.12, ARCHITECTURE.md mục 6.5): vào map mới chỉ tải/sinh phần còn thiếu,
// rời map thì giải phóng texture không dùng chung. File `.tmj` lấy qua `?url` và tải lười (không bundle vào JS).
// Texture nhân vật không thuộc manifest: sinh lười theo entity trong AOI và preview (D-40).
import type { MapId } from '@dw/shared';
import dawnVillageUrl from '@dw/shared/content/maps/dawn_village.tmj?url';
import windyMeadowUrl from '@dw/shared/content/maps/windy_meadow.tmj?url';
import type { MapTextureKey } from './texture-keys';

export interface MapAssetEntry {
  readonly tilemapUrl: string;
  readonly textures: readonly MapTextureKey[];
}

export const MAP_ASSET_MANIFEST: Readonly<Record<MapId, MapAssetEntry>> = {
  dawn_village: {
    tilemapUrl: dawnVillageUrl,
    textures: [
      'tiles_village',
      'bg_village_far',
      'bg_village_near',
      'decor_house',
      'decor_sign',
      'decor_tree',
      'fx_portal',
    ],
  },
  windy_meadow: {
    tilemapUrl: windyMeadowUrl,
    textures: ['tiles_meadow', 'bg_meadow_far', 'bg_meadow_near', 'decor_rock', 'decor_tree', 'fx_portal'],
  },
};

/** Key texture mà cả hai map cùng dùng (không giải phóng khi đi qua lại giữa hai map đó). */
export function sharedMapTextures(a: MapId, b: MapId): MapTextureKey[] {
  const other = new Set(MAP_ASSET_MANIFEST[b].textures);
  return MAP_ASSET_MANIFEST[a].textures.filter((key) => other.has(key));
}
