// Tiếng hiệu ứng (AS-010), mỗi tiếng ≤ 0,5 s: `sfx_jump` (quét cao dần, lúc nhân vật của mình bắt đầu nhảy) và
// `sfx_ui_click` (tiếng tách ngắn khi bấm nút giao diện).
import { createRng, hashSeed } from '../prng';
import { PROCEDURAL_AUDIO_SAMPLE_RATE, type GeneratedAudio } from './generated-audio';
import { createSamples, fadeEdges, normalizePeak, renderNote } from './synth';

export const SFX_JUMP_SEC = 0.18;
export const SFX_UI_CLICK_SEC = 0.05;

export function generateSfxJump(): GeneratedAudio {
  const sr = PROCEDURAL_AUDIO_SAMPLE_RATE;
  const out = createSamples(SFX_JUMP_SEC, sr);
  const duration = SFX_JUMP_SEC - 0.002;
  renderNote(
    out,
    sr,
    { wave: 'triangle', gain: 0.6, attackSec: 0.004, releaseSec: 0.07, decayPerSec: 6 },
    { startSec: 0, durationSec: duration, freq: 300, endFreq: 820 },
  );
  renderNote(
    out,
    sr,
    { wave: 'sine', gain: 0.2, attackSec: 0.004, releaseSec: 0.07, decayPerSec: 8 },
    { startSec: 0, durationSec: duration, freq: 600, endFreq: 1640 },
  );
  normalizePeak(out, 0.6);
  fadeEdges(out, sr, 0.002);
  return { sampleRate: sr, samples: out, loop: false };
}

export function generateSfxUiClick(): GeneratedAudio {
  const sr = PROCEDURAL_AUDIO_SAMPLE_RATE;
  const out = createSamples(SFX_UI_CLICK_SEC, sr);
  renderNote(
    out,
    sr,
    { wave: 'sine', gain: 0.7, attackSec: 0.001, releaseSec: 0.03, decayPerSec: 60 },
    { startSec: 0, durationSec: SFX_UI_CLICK_SEC - 0.002, freq: 1400, endFreq: 900 },
  );
  renderNote(
    out,
    sr,
    { wave: 'noise', gain: 0.15, attackSec: 0.0005, releaseSec: 0.006, decayPerSec: 0 },
    { startSec: 0, durationSec: 0.008, freq: 1 },
    createRng(hashSeed('sfx_ui_click')),
  );
  normalizePeak(out, 0.5);
  fadeEdges(out, sr, 0.001);
  return { sampleRate: sr, samples: out, loop: false };
}
