// `bgm_village` — nhạc nền Làng Bình Minh (AS-009): nhịp 4/4 thong thả, thang ngũ cung trưởng, tiếng chính sóng
// tam giác mềm. Vòng lặp 12 ô nhịp × 4 phách ở 96 BPM = 30 s.
import type { GeneratedAudio } from './generated-audio';
import { composeTheme, type ThemeSpec } from './theme-composer';

export const BGM_VILLAGE_SPEC: ThemeSpec = {
  seed: 'bgm_village',
  bpm: 96,
  beatsPerBar: 4,
  bars: 12,
  rootMidi: 67, // G4
  scale: [0, 2, 4, 7, 9],
  progression: [0, 3, 1, 4],
  rhythms: [
    [1, 1, 1, 1],
    [2, 1, 1],
    [1, 0.5, 0.5, 2],
    [1.5, 0.5, 1, -1],
    [1, 1, 2],
  ],
  arrangement: [0, 1, 0, 2, 0, 1],
  lead: { wave: 'triangle', gain: 0.34, attackSec: 0.012, releaseSec: 0.08, decayPerSec: 1.2 },
  bass: { wave: 'sine', gain: 0.32, attackSec: 0.01, releaseSec: 0.06, decayPerSec: 2 },
  pad: { wave: 'sine', gain: 0.07, attackSec: 0.35, releaseSec: 0.35, decayPerSec: 0 },
};

export function generateBgmVillage(): GeneratedAudio {
  return composeTheme(BGM_VILLAGE_SPEC);
}
