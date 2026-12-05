import { aabbFromRect, CollisionGrid, createPlayerState, type PlayerPhysicsState } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { type LoadedPortal, MapService, readMapSources } from '../map';
import { overlappingPortal, pushOutOfPortal, shouldNotify } from './portal-rules';

const maps = new MapService(readMapSources());
const dawn = maps.get('dawn_village');
const meadow = maps.get('windy_meadow');

function portal(id: number, x: number, y: number, width: number, height: number): LoadedPortal {
  return {
    id,
    name: `p${id}`,
    x,
    y,
    width,
    height,
    targetMap: 'windy_meadow',
    targetSpawn: 'default',
    minLevel: 1,
    box: aabbFromRect(x, y, width, height),
  };
}

const at = (x: number, y: number, vx = 0): PlayerPhysicsState => ({ ...createPlayerState(x, y, 'right'), vx });

describe('overlappingPortal (AABB nửa mở)', () => {
  const toMeadow = dawn.portals[0];

  it('map dawn_village có cổng to_windy_meadow ở mép phải', () => {
    expect(toMeadow?.name).toBe('to_windy_meadow');
    expect(toMeadow?.box).toEqual({ left: 3776, top: 416, right: 3840, bottom: 512 });
  });

  it('chỉ chạm cạnh trái/trên thì chưa vào cổng', () => {
    expect(overlappingPortal(at(3766, 512), dawn)).toBeUndefined();
    expect(overlappingPortal(at(3766.01, 512), dawn)?.name).toBe('to_windy_meadow');
    expect(overlappingPortal(at(3800, 416), dawn)).toBeUndefined();
    expect(overlappingPortal(at(3800, 416.01), dawn)?.name).toBe('to_windy_meadow');
    expect(overlappingPortal(at(400, 512), dawn)).toBeUndefined();
  });

  it('nhiều cổng chồng nhau: lấy cổng đầu tiên theo thứ tự trong file', () => {
    const map = { portals: [portal(1, 100, 0, 64, 96), portal(2, 90, 0, 64, 96)] };
    expect(overlappingPortal(at(130, 96), map)?.id).toBe(1);
    expect(overlappingPortal(at(85, 96), map)?.id).toBe(2);
  });
});

describe('pushOutOfPortal (A-204)', () => {
  it('đi từ trái vào → đặt sát mép trái, vx = 0, giữ y và trạng thái khác', () => {
    const p = dawn.portals[0];
    if (p === undefined) throw new Error('thiếu portal');
    const before = { ...at(3780, 512, 220), grounded: true };
    const out = pushOutOfPortal(before, p, 3770, dawn.grid);
    expect(out).toEqual({ ...before, x: 3766, vx: 0 });
    expect(overlappingPortal(out, dawn)).toBeUndefined();
  });

  it('đi từ phải vào → phía phải; phía đó là tường ngoài mép map thì thử phía kia', () => {
    const p = meadow.portals[0];
    if (p === undefined) throw new Error('thiếu portal');
    expect(p.box).toEqual({ left: 0, top: 544, right: 64, bottom: 640 });
    const fromRight = pushOutOfPortal(at(60, 640, -220), p, 80, meadow.grid);
    expect(fromRight.x).toBe(74);
    expect(fromRight.vx).toBe(0);
    // xStart ở nửa trái (≤ tâm 32): phía trái là x = −10 (ngoài mép, rắn) → sang phải.
    expect(pushOutOfPortal(at(20, 640), p, 32, meadow.grid).x).toBe(74);
  });

  it('dawn_village: phía phải của cổng là ngoài mép map → luôn về trái', () => {
    const p = dawn.portals[0];
    if (p === undefined) throw new Error('thiếu portal');
    expect(pushOutOfPortal(at(3830, 512), p, 3835, dawn.grid).x).toBe(3766);
  });

  it('hai phía đều bị chặn → giữ x đầu tick', () => {
    const grid = CollisionGrid.fromAscii(['#..#', '#..#', '#..#', '####']);
    const p = portal(9, 40, 0, 48, 96); // ô 1–2, hai bên là tường
    const out = pushOutOfPortal(at(60, 96, 50), p, 57.25, grid);
    expect(out.x).toBe(57.25);
    expect(out.vx).toBe(0);
  });
});

describe('shouldNotify (≤ 1 lần mỗi PORTAL_COOLDOWN_MS)', () => {
  it('lần đầu luôn được; sau đó chờ đủ 1000 ms', () => {
    expect(shouldNotify(Number.NEGATIVE_INFINITY, 0)).toBe(true);
    expect(shouldNotify(1_000, 1_999)).toBe(false);
    expect(shouldNotify(1_000, 2_000)).toBe(true);
  });
});
