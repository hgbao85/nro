// A-221: tên map ở HUD và Bản đồ thế giới lấy từ `vi.maps` (client không tải `.tmj` của map khác, NT1-20), nên
// `vi.maps` phải trùng thuộc tính `displayName` của từng `.tmj`.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import windyMeadowRaw from '@dw/shared/content/maps/windy_meadow.tmj?raw';
import { MAP_IDS, parseTiledMap, type MapId } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { vi } from './vi';

const RAW: Readonly<Record<MapId, string>> = { dawn_village: dawnVillageRaw, windy_meadow: windyMeadowRaw };

function displayLabelOf(mapId: MapId): string {
  const result = parseTiledMap(mapId, JSON.parse(RAW[mapId]) as unknown);
  if (!result.ok) throw new Error(`map ${mapId} lỗi: ${JSON.stringify(result.issues)}`);
  return result.map.properties.displayName;
}

describe('vi.maps', () => {
  it('có đúng một tên cho mỗi map của MAP_IDS', () => {
    expect(Object.keys(vi.maps).sort()).toEqual([...MAP_IDS].sort());
  });

  it.each(MAP_IDS.map((id) => [id]))('%s: trùng displayName trong .tmj', (mapId) => {
    expect(vi.maps[mapId]).toBe(displayLabelOf(mapId));
    expect(vi.maps[mapId]).toBe(vi.maps[mapId].normalize('NFC'));
  });
});
