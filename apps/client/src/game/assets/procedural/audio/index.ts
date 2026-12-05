// Điểm vào của bộ sinh âm thanh GĐ1 (D-45, AS-009, AS-010). Thuần TS: không Web Audio, không Phaser.
// AudioEngine (game/audio/) tạo AudioBuffer từ kết quả; file âm thanh thật về sau thay vào theo cùng key.
import type { AudioKey } from './audio-keys';
import { generateBgmMeadow } from './bgm-meadow';
import { generateBgmVillage } from './bgm-village';
import type { GeneratedAudio } from './generated-audio';
import { generateSfxJump, generateSfxUiClick } from './sfx';

export { BGM_KEYS, bgmKeyForMusic, isBgmKey, SFX_KEYS, type AudioKey, type BgmKey, type SfxKey } from './audio-keys';
export { PROCEDURAL_AUDIO_SAMPLE_RATE, type GeneratedAudio } from './generated-audio';

const GENERATORS: Readonly<Record<AudioKey, () => GeneratedAudio>> = {
  bgm_village: generateBgmVillage,
  bgm_meadow: generateBgmMeadow,
  sfx_jump: generateSfxJump,
  sfx_ui_click: generateSfxUiClick,
};

/** Sinh âm thanh theo key; không có trạng thái, cùng key luôn ra cùng mẫu. */
export function generateAudio(key: AudioKey): GeneratedAudio {
  return GENERATORS[key]();
}
