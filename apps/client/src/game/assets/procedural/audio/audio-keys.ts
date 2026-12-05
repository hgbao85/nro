// Key âm thanh GĐ1 (ASSETS.md mục 4.5, AS-009, AS-010): cùng key mà file âm thanh thật về sau dùng.
// Nhạc nền `bgm_{theme}` = thuộc tính map `music`; tiếng hiệu ứng `sfx_{name}` dùng chung mọi map.

export const BGM_KEYS = ['bgm_village', 'bgm_meadow'] as const;
export type BgmKey = (typeof BGM_KEYS)[number];

export const SFX_KEYS = ['sfx_jump', 'sfx_ui_click'] as const;
export type SfxKey = (typeof SFX_KEYS)[number];

export type AudioKey = BgmKey | SfxKey;

export function isBgmKey(value: string): value is BgmKey {
  return (BGM_KEYS as readonly string[]).includes(value);
}

/** Nhạc nền theo thuộc tính `music` của map; giá trị lạ → `null` (không phát gì, không lỗi). */
export function bgmKeyForMusic(music: string): BgmKey | null {
  return isBgmKey(music) ? music : null;
}
