// Bản sao đã sửa của hai map GĐ1 cho integration test (MapModule nhận qua `listenTestApp({ mapSources })`): cùng
// MAP_IDS, chỉ đổi thuộc tính cần kiểm (vd. `minLevel` của portal để kiểm nhánh "Cần đạt cấp…", D-38).
import { isMapId, type MapId, type MapSource } from '@dw/shared';
import { readMapSources } from '../../src/modules/map';

type JsonObject = Record<string, unknown>;

const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);
const arrayOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Bản sao sâu của `readMapSources()`; `edit` sửa tại chỗ JSON của từng map. */
export function patchedMapSources(edit: (mapId: MapId, json: JsonObject) => void): MapSource[] {
  return readMapSources().map((source) => {
    const json: unknown = structuredClone(source.json);
    if (!isObject(json) || !isMapId(source.mapId)) throw new Error(`map ${source.mapId}: nguồn không hợp lệ`);
    edit(source.mapId, json);
    return { mapId: source.mapId, json };
  });
}

/** Đặt property `minLevel` của portal có tên `portalTitle` (trong layer `portals` của bất kỳ map nào). */
export function withPortalMinLevel(portalTitle: string, minLevel: number): MapSource[] {
  let found = false;
  const sources = patchedMapSources((_mapId, json) => {
    for (const layer of arrayOf(json.layers)) {
      if (!isObject(layer) || layer.name !== 'portals') continue;
      for (const portal of arrayOf(layer.objects)) {
        if (!isObject(portal) || portal.name !== portalTitle) continue;
        for (const prop of arrayOf(portal.properties)) {
          if (isObject(prop) && prop.name === 'minLevel') {
            prop.value = minLevel;
            found = true;
          }
        }
      }
    }
  });
  if (!found) throw new Error(`không có portal "${portalTitle}" mang thuộc tính minLevel`);
  return sources;
}
