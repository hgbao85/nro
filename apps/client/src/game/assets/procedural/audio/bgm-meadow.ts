// `bgm_meadow` — nhạc nền Đồng Cỏ Gió (AS-009): nhịp 3/4 nhẹ, thang trưởng, tiếng chính sóng vuông mềm.
// Vòng lặp 16 ô nhịp × 3 phách ở 132 BPM ≈ 21,8 s.
import type { GeneratedAudio } from './generated-audio';
import { composeTheme, type ThemeSpec } from './theme-composer';

export const BGM_MEADOW_SPEC: ThemeSpec = {
  seed: 'bgm_meadow',
  bpm: 132,
  beatsPerBar: 3,
  bars: 16,
  rootMidi: 69, // A4
  scale: [0, 2, 4, 5, 7, 9, 11],
  progression: [0, 4, 5, 3],
  rhythms: [
    [1, 1, 1],
    [2, 1],
    [1, 2],
    [0.5, 0.5, 1, 1],
    [1.5, 0.5, 1],
  ],
  arrangement: [0, 1, 0, 2, 0, 1, 0, 2],
  lead: { wave: 'pulse', gain: 0.22, attackSec: 0.008, releaseSec: 0.06, decayPerSec: 1.6 },
  bass: { wave: 'triangle', gain: 0.3, attackSec: 0.01, releaseSec: 0.05, decayPerSec: 2.5 },
  pad: { wave: 'sine', gain: 0.06, attackSec: 0.3, releaseSec: 0.3, decayPerSec: 0 },
};

export function generateBgmMeadow(): GeneratedAudio {
  return composeTheme(BGM_MEADOW_SPEC);
}
