// Golden run 10.000 bước (ARCHITECTURE.md mục 9.6 ý 5, NT1-17). Fixture sinh một lần bằng
// __fixtures__/generate-golden-run.spec.ts; `e2e/physics-parity.spec.ts` phát lại cùng fixture trong trình duyệt.

import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/golden-run.json';
import { hashPhysicsState, replayGoldenRun, type GoldenRunFixture } from './golden-replay';
import { createPlayerState } from './player-state';

const golden: GoldenRunFixture = fixture;

describe('golden run vật lý', () => {
  it('fixture có đúng 10.000 bước input hợp lệ', () => {
    expect(golden.inputs).toHaveLength(10_000);
    expect(golden.steps).toBe(10_000);
    expect(/^[0-9a-f]+$/.test(golden.inputs)).toBe(true);
    expect(golden.checkpoints).toHaveLength(10_000 / golden.checkpointEvery);
  });

  it('phát lại cho kết quả trùng khít từng bước (digest), checkpoint và trạng thái cuối', () => {
    const result = replayGoldenRun(golden);
    expect(result.digest).toBe(golden.digest);
    expect(result.respawns).toBe(golden.respawns);
    expect(result.checkpoints).toEqual(golden.checkpoints);
    expect(result.final).toEqual(golden.final);
  });

  it('chạy lại nhiều lần trong cùng tiến trình vẫn giống hệt', () => {
    expect(replayGoldenRun(golden)).toEqual(replayGoldenRun(golden));
  });

  it('digest nhạy với mọi trường của trạng thái', () => {
    const s = createPlayerState(100, 200);
    const base = hashPhysicsState(0, s);
    const variants = [
      { ...s, x: 100.01 },
      { ...s, y: 199.99 },
      { ...s, vx: -0.01 },
      { ...s, vy: 0.01 },
      { ...s, grounded: true },
      { ...s, facingLeft: true },
      { ...s, jumpHeld: true },
      { ...s, coyoteTicks: 1 },
      { ...s, jumpBufferTicks: 1 },
    ];
    for (const v of variants) expect(hashPhysicsState(0, v)).not.toBe(base);
  });

  it('input lạ trong fixture bị từ chối', () => {
    expect(() => replayGoldenRun({ ...golden, inputs: '00z0' })).toThrow(/bước 3/);
  });
});
