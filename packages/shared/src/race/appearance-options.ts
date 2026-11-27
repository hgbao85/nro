// Tập giá trị hợp lệ của chủng tộc và ngoại hình (PROTOCOL.md mục 4, MASTER_SPEC.md Phần 4.5, D-40).
import type { Gender, Race } from '../protocol/payloads';

export const RACE_IDS = ['HUMAN', 'SPIRIT', 'BLOOD'] as const satisfies readonly Race[];
export const GENDERS = ['MALE', 'FEMALE'] as const satisfies readonly Gender[];

export const HAIR_STYLE_COUNT = 4; // hairStyle 0..3, cả 4 kiểu dùng cho cả hai giới (D-40)
export const HAIR_COLOR_COUNT = 4; // hairColor 0..3
export const OUTFIT_COLOR_COUNT = 3; // outfitColor 0..2

/** Chỉ số giới tính trong texture key `_g{0|1}` (ASSETS.md mục 4.4, D-40). */
export const GENDER_INDEX: Readonly<Record<Gender, 0 | 1>> = { MALE: 0, FEMALE: 1 };
