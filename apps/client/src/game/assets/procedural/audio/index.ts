// Điểm vào của bộ sinh âm thanh GĐ1 (D-45, AS-009, AS-010). Thuần TS: không Web Audio, không Phaser.
// AudioEngine (game/audio/) sinh theo từng lát bằng `createAudioJob` rồi tạo AudioBuffer từ kết quả (A-257); file âm
// thanh thật về sau thay vào theo cùng key.
import { createPlanJob, finishAudioJob, type AudioJob, type AudioPlan } from './audio-job';
import type { AudioKey } from './audio-keys';
import { planBgmMeadow } from './bgm-meadow';
import { planBgmVillage } from './bgm-village';
import type { GeneratedAudio } from './generated-audio';
import { planSfxJump, planSfxUiClick } from './sfx';

export { finishAudioJob, type AudioJob } from './audio-job';
export { BGM_KEYS, bgmKeyForMusic, isBgmKey, SFX_KEYS, type AudioKey, type BgmKey, type SfxKey } from './audio-keys';
export { PROCEDURAL_AUDIO_SAMPLE_RATE, type GeneratedAudio } from './generated-audio';

const PLANNERS: Readonly<Record<AudioKey, () => AudioPlan>> = {
  bgm_village: planBgmVillage,
  bgm_meadow: planBgmMeadow,
  sfx_jump: planSfxJump,
  sfx_ui_click: planSfxUiClick,
};

/** Việc sinh âm thanh của một key, làm dần bằng `step`; cùng key luôn ra cùng mẫu dù chia bao nhiêu lát. */
export function createAudioJob(key: AudioKey): AudioJob {
  return createPlanJob(PLANNERS[key]());
}

/** Sinh âm thanh theo key trong một lượt; không có trạng thái, cùng key luôn ra cùng mẫu. */
export function generateAudio(key: AudioKey): GeneratedAudio {
  return finishAudioJob(createAudioJob(key));
}
