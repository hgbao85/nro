// Tiếng hiệu ứng (AS-010), mỗi tiếng ≤ 0,5 s: `sfx_jump` (quét cao dần, lúc nhân vật của mình bắt đầu nhảy) và
// `sfx_ui_click` (tiếng tách ngắn khi bấm nút giao diện).
import { createRng, hashSeed } from '../prng';
import type { AudioPlan } from './audio-job';
import { PROCEDURAL_AUDIO_SAMPLE_RATE } from './generated-audio';

export const SFX_JUMP_SEC = 0.18;
export const SFX_UI_CLICK_SEC = 0.05;

export function planSfxJump(): AudioPlan {
  const duration = SFX_JUMP_SEC - 0.002;
  return {
    sampleRate: PROCEDURAL_AUDIO_SAMPLE_RATE,
    seconds: SFX_JUMP_SEC,
    notes: [
      {
        voice: { wave: 'triangle', gain: 0.6, attackSec: 0.004, releaseSec: 0.07, decayPerSec: 6 },
        note: { startSec: 0, durationSec: duration, freq: 300, endFreq: 820 },
      },
      {
        voice: { wave: 'sine', gain: 0.2, attackSec: 0.004, releaseSec: 0.07, decayPerSec: 8 },
        note: { startSec: 0, durationSec: duration, freq: 600, endFreq: 1640 },
      },
    ],
    peak: 0.6,
    fadeSec: 0.002,
    loop: false,
  };
}

export function planSfxUiClick(): AudioPlan {
  return {
    sampleRate: PROCEDURAL_AUDIO_SAMPLE_RATE,
    seconds: SFX_UI_CLICK_SEC,
    notes: [
      {
        voice: { wave: 'sine', gain: 0.7, attackSec: 0.001, releaseSec: 0.03, decayPerSec: 60 },
        note: { startSec: 0, durationSec: SFX_UI_CLICK_SEC - 0.002, freq: 1400, endFreq: 900 },
      },
      {
        voice: { wave: 'noise', gain: 0.15, attackSec: 0.0005, releaseSec: 0.006, decayPerSec: 0 },
        note: { startSec: 0, durationSec: 0.008, freq: 1 },
        rng: createRng(hashSeed('sfx_ui_click')),
      },
    ],
    peak: 0.5,
    fadeSec: 0.001,
    loop: false,
  };
}
