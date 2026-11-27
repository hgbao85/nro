// Barrel của physics (P1-09). Dùng chung server (MovementModule) và client (prediction-system).
//
// Dựng lưới va chạm từ layer `collision` đã parse của file .tmj:
//   const grid = new CollisionGrid(layer.width, layer.height, layer.data); // data row-major, giá trị 0 | 1 | 2
// Mỗi tick:
//   p.phys = stepPlayer(p.phys, buttons, grid, TICK_SEC);
//   if (isBelowMap(p.phys, grid)) { /* respawn ở server: spawn `default` của khu hiện tại (D-38, D-39) */ }
//   const anim = deriveAnim(p.phys); const flags = physicsFlags(p.phys) | (linkdead ? EntityFlags.LINKDEAD : 0);

export { aabbFromRect, aabbOverlaps, playerAabb, type Aabb } from './aabb';
export { CollisionGrid, TileKind } from './collision-grid';
export {
  hashPhysicsState,
  replayGoldenRun,
  type GoldenCheckpoint,
  type GoldenRunFixture,
  type GoldenRunInput,
  type GoldenRunResult,
} from './golden-replay';
export { deriveAnim, physicsFlags, stepPlayer, withServerKinematics } from './player-physics';
export { createPlayerState, isBelowMap, quantizeState, round2, type PlayerPhysicsState } from './player-state';
export { sweepX, sweepY, type SweepResult } from './tile-sweep';
