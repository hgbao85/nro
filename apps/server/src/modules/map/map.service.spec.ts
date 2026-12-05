import { aabbFromRect, MAP_IDS, MapValidationError, TileKind } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { readMapSources } from './map-sources';
import { MapService } from './map.service';

function loadedService(): MapService {
  const s = new MapService(readMapSources());
  s.onModuleInit();
  return s;
}

describe('MapService (P1-27)', () => {
  it('nạp đủ hai map GĐ1 theo thứ tự MAP_IDS với đúng kích thước lưới', () => {
    const maps = loadedService();
    expect(maps.ids).toEqual(MAP_IDS);
    const dawn = maps.get('dawn_village');
    expect([dawn.grid.widthTiles, dawn.grid.heightTiles]).toEqual([120, 20]);
    expect([dawn.widthPx, dawn.heightPx]).toEqual([3840, 640]);
    const windy = maps.get('windy_meadow');
    expect([windy.grid.widthTiles, windy.grid.heightTiles]).toEqual([140, 24]);
    expect([windy.widthPx, windy.heightPx]).toEqual([4480, 768]);
  });

  it('có spawn default, tên hiển thị, version và tra spawn theo tên', () => {
    const maps = loadedService();
    const dawn = maps.get('dawn_village');
    expect(dawn.defaultSpawn).toMatchObject({ name: 'default', x: 400, y: 512, facing: 'right' });
    expect(dawn.displayName).toBe('Làng Bình Minh');
    expect(dawn.version).toBe(1);
    expect(dawn.spawn('from_windy_meadow')).toMatchObject({ x: 3600, y: 512, facing: 'left' });
    expect(dawn.spawn('khong_co')).toBeUndefined();
    expect(maps.get('windy_meadow').defaultSpawn).toMatchObject({ x: 336, y: 640 });
  });

  it('portal có hộp AABB đúng hình chữ nhật Tiled và đích hợp lệ', () => {
    const maps = loadedService();
    for (const id of maps.ids) {
      const map = maps.get(id);
      expect(map.portals.length).toBeGreaterThan(0);
      for (const p of map.portals) {
        expect(p.box).toEqual(aabbFromRect(p.x, p.y, p.width, p.height));
        const target = maps.find(p.targetMap);
        expect(target).toBeDefined();
        expect(target?.spawn(p.targetSpawn)).toBeDefined();
      }
    }
    const portal = maps.get('dawn_village').portals[0];
    expect(portal?.box).toEqual({ left: 3776, top: 416, right: 3840, bottom: 512 });
  });

  it('lưới va chạm dựng từ layer collision (mặt đất làng ở hàng 16)', () => {
    const grid = loadedService().get('dawn_village').grid;
    expect(grid.tileAt(10, 15)).toBe(TileKind.EMPTY);
    expect(grid.tileAt(10, 16)).toBe(TileKind.SOLID);
  });

  it('find: chuỗi lạ → undefined', () => {
    const maps = loadedService();
    expect(maps.find('khong_ton_tai')).toBeUndefined();
    expect(maps.find('')).toBeUndefined();
    expect(maps.find('dawn_village')?.mapId).toBe('dawn_village');
  });

  it('nguồn map hỏng → MapValidationError lúc khởi động (server không lên)', () => {
    const sources = readMapSources().map((s) => (s.mapId === 'windy_meadow' ? { ...s, json: { broken: true } } : s));
    const maps = new MapService(sources);
    expect(() => maps.onModuleInit()).toThrow(MapValidationError);
  });

  it('thiếu một map trong MAP_IDS → lỗi', () => {
    const maps = new MapService(readMapSources().filter((s) => s.mapId !== 'windy_meadow'));
    expect(() => maps.onModuleInit()).toThrow(MapValidationError);
  });
});
