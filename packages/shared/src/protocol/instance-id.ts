// Mã khu (instance) và tên room Socket.IO của khu (PROTOCOL.md mục 5.8, ARCHITECTURE.md mục 10.1, D-38).
// Dùng chung cho MapInstance ở server và hud-store ở client (không có bản sao parser phía client).

export const MAP_ROOM_PREFIX = 'map:';

/** Cùng regex với `MapReadyPayloadSchema.instanceId`: `{mapId}:{instanceNo}`, instanceNo 1..9999. */
const INSTANCE_ID_RE = /^([a-z0-9_]{1,32}):([1-9]\d{0,3})$/;

/** `${mapId}:${instanceNo}`. */
export function formatInstanceId(mapId: string, instanceNo: number): string {
  return `${mapId}:${instanceNo}`;
}

/** Tách `{mapId}:{instanceNo}`; sai dạng → null. */
export function parseInstanceId(instanceId: string): { mapId: string; instanceNo: number } | null {
  const match = INSTANCE_ID_RE.exec(instanceId);
  if (match === null) return null;
  return { mapId: match[1] ?? '', instanceNo: Number(match[2]) };
}

/** Room Socket.IO của khu: `map:{mapId}:{instanceNo}`. */
export function mapRoomOf(instanceId: string): string {
  return `${MAP_ROOM_PREFIX}${instanceId}`;
}
