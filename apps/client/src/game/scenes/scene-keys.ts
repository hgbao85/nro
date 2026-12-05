// Key của các scene Phaser (ARCHITECTURE.md mục 6.4).
export const SceneKey = { BOOT: 'boot', WORLD: 'world', TRANSITION: 'transition' } as const;
export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];
