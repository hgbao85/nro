// Võ phục và tư thế D-48 (ASSETS.md mục 4.3, 4.7): cả 3 tộc lộ cẳng tay (áo cộc tay/sát nách) với băng quấn cổ tay,
// lộ băng cổ chân ở chân trước; JUMP frame 0 vươn nắm đấm ra ngoài đầu, frame 1 co gối (gối trên hông, trước thân).
import { GENDERS, HAIR_STYLE_COUNT, RACE_IDS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { KEY_COLORS } from '../key-colors';
import { alphaAt, getPixel, type Rgba } from '../pixel-image';
import { bodyShape } from './body-shape';
import { CharacterSheetFactory } from './character-factory';
import { ARM_STAMP, fromEnd, LEG_STAMP, traceLimb } from './limb-kit';
import { framePose } from './poses';
import { buildRig } from './rig';
import { characterFrameRect } from './sheet-layout';

const factory = new CharacterSheetFactory();
const SKIN = new Set<Rgba>(Object.values(KEY_COLORS.skin));
const TRIM = new Set<Rgba>(Object.values(KEY_COLORS.trim));

describe('võ phục D-48 ý 4: băng quấn cổ tay, cổ chân, cẳng tay trần', () => {
  it.each(RACE_IDS)('%s: cả hai dáng, mọi frame idle', (race) => {
    for (const gender of GENDERS) {
      const body = factory.layer(race, gender, 0, 'body');
      for (let i = 0; i < 4; i++) {
        const f = characterFrameRect('idle', i);
        const rig = buildRig(bodyShape(race, gender), framePose('idle', i));
        const at = (x: number, y: number): Rgba => getPixel(body, f.x + x, f.y + y);
        const label = `${race} ${gender} idle_${i}`;
        const arm = rig.frontArm;
        const armCells = traceLimb([arm.shoulder, arm.elbow, arm.hand], ARM_STAMP);
        const armAt = (end: number): Rgba[] =>
          armCells.cells.filter((c) => fromEnd(c, armCells) === end).map((c) => at(c.x, c.y));
        // băng cổ tay: ô sát nắm đấm màu viền; cẳng tay trần: có da trước băng (áo cộc tay/sát nách)
        expect(
          armAt(1).some((c) => TRIM.has(c)),
          `${label} băng cổ tay`,
        ).toBe(true);
        expect(
          [2, 3].some((e) => armAt(e).some((c) => SKIN.has(c))),
          `${label} cẳng tay`,
        ).toBe(true);
        // băng cổ chân của chân trước lộ ngay trên giày (không bị vạt áo che)
        const leg = rig.frontLeg;
        const legCells = traceLimb([leg.hip, leg.knee, leg.foot], LEG_STAMP);
        const ankle = legCells.cells.some((c) => fromEnd(c, legCells) === 1 && TRIM.has(at(c.x, c.y)));
        expect(ankle, `${label} băng cổ chân`).toBe(true);
      }
    }
  });
});

describe('tư thế nhảy D-48 ý 3', () => {
  it('JUMP frame 0: nắm đấm trước vươn lên ngoài đầu, trên vai, không bị tóc che hết', () => {
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        const rig = buildRig(bodyShape(race, gender), framePose('jump', 0));
        const { hand } = rig.frontArm;
        expect(hand.x, `${race} ${gender}`).toBeGreaterThan(rig.head.x + rig.head.w);
        expect(hand.y + 1, `${race} ${gender}`).toBeLessThan(rig.torsoTop - 4);
        const f = characterFrameRect('jump', 0);
        const body = factory.layer(race, gender, 0, 'body');
        for (let h = 0; h < HAIR_STYLE_COUNT; h++) {
          const front = factory.layer(race, gender, h, 'hairFront');
          let shown = 0;
          for (const [dx, dy] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ] as const) {
            const x = f.x + hand.x + dx;
            const y = f.y + hand.y + dy;
            if (SKIN.has(getPixel(body, x, y)) && alphaAt(front, x, y) === 0) shown += 1;
          }
          expect(shown, `${race} ${gender} hairStyle ${h}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('JUMP frame 1: co gối — gối trước cao hơn hông, nhô trước thân; thân không chạm hàng 29–31', () => {
    for (const race of RACE_IDS) {
      for (const gender of GENDERS) {
        const rig = buildRig(bodyShape(race, gender), framePose('jump', 1));
        const { hip, knee, foot } = rig.frontLeg;
        const belt = rig.torsoSpan(rig.beltY);
        expect(knee.y, `${race} ${gender}`).toBeLessThan(hip.y - 1);
        expect(knee.x, `${race} ${gender}`).toBeGreaterThan((belt?.x1 ?? 99) + 1);
        expect(foot.x, `${race} ${gender} cẳng chân gập về dưới hông`).toBeLessThan(knee.x);
        const f = characterFrameRect('jump', 1);
        const body = factory.layer(race, gender, 0, 'body');
        expect(alphaAt(body, f.x + knee.x + 1, f.y + knee.y), `${race} ${gender} gối lộ`).toBe(255);
        for (let y = 29; y < 32; y++)
          for (let x = 0; x < 32; x++) expect(alphaAt(body, f.x + x, f.y + y), `${race} ${gender} chân nhấc`).toBe(0);
      }
    }
  });
});
