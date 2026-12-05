// Mã khu `{mapId}:{instanceNo}` và room `map:{instanceId}` (PROTOCOL.md mục 5.8, D-38).
import { describe, expect, it } from 'vitest';
import { formatInstanceId, MAP_ROOM_PREFIX, mapRoomOf, parseInstanceId } from './instance-id';
import { MapReadyPayloadSchema } from './schemas';

describe('instance-id', () => {
  it('format rồi parse ra đúng giá trị ban đầu', () => {
    expect(formatInstanceId('dawn_village', 1)).toBe('dawn_village:1');
    expect(parseInstanceId('dawn_village:1')).toEqual({ mapId: 'dawn_village', instanceNo: 1 });
    expect(parseInstanceId(formatInstanceId('windy_meadow', 9999))).toEqual({
      mapId: 'windy_meadow',
      instanceNo: 9999,
    });
  });

  it.each([
    'dawn_village',
    'dawn_village:0',
    'dawn_village:01',
    'dawn_village:10000',
    'Dawn:1',
    ':1',
    'a:b',
    'a:1:2',
    '',
  ])('sai dạng "%s" → null', (id) => {
    expect(parseInstanceId(id)).toBeNull();
  });

  it('cùng luật với MapReadyPayloadSchema.instanceId', () => {
    for (const id of ['dawn_village:1', 'dawn_village:10', 'a:9999', 'dawn_village:0', 'x:01', 'UP:1']) {
      const parsed = MapReadyPayloadSchema.safeParse({ mapId: 'dawn_village', instanceId: id }).success;
      expect(parseInstanceId(id) !== null).toBe(parsed);
    }
  });

  it('room của khu có tiền tố map:', () => {
    expect(MAP_ROOM_PREFIX).toBe('map:');
    expect(mapRoomOf('dawn_village:2')).toBe('map:dawn_village:2');
  });
});
