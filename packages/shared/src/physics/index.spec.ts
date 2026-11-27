import { describe, expect, it } from 'vitest';
import { AnimId, Buttons, TICK_SEC } from '../constants';
import * as physics from './index';

describe('barrel physics', () => {
  it('export đủ API dùng chung cho server và client', () => {
    expect(Object.keys(physics).sort()).toEqual(
      [
        'CollisionGrid',
        'TileKind',
        'aabbFromRect',
        'aabbOverlaps',
        'createPlayerState',
        'deriveAnim',
        'hashPhysicsState',
        'isBelowMap',
        'physicsFlags',
        'playerAabb',
        'quantizeState',
        'replayGoldenRun',
        'round2',
        'stepPlayer',
        'sweepX',
        'sweepY',
        'withServerKinematics',
      ].sort(),
    );
  });

  it('dựng lưới từ layer collision rồi chạy như ví dụ trong index.ts', () => {
    const layer = { width: 3, height: 2, data: [0, 0, 0, 1, 1, 1] };
    const grid = new physics.CollisionGrid(layer.width, layer.height, layer.data);
    const spawn = physics.createPlayerState(48, 32, 'left', grid);
    expect(spawn).toMatchObject({ grounded: true, facingLeft: true });
    expect(physics.deriveAnim(spawn)).toBe(AnimId.IDLE);
    const s = physics.stepPlayer(spawn, Buttons.RIGHT, grid, TICK_SEC);
    expect(s).toMatchObject({ x: 59, y: 32, vx: 220, grounded: true, facingLeft: false });
    expect(physics.isBelowMap(s, grid)).toBe(false);
  });
});
