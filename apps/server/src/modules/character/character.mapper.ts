// Dòng `characters` → `CharacterSummary` (PROTOCOL.md mục 10.3): chỉ trường công khai của chính chủ; cột JSON
// `appearance` bỏ `v` trước khi gửi và giữ nguyên `gender` (DATABASE.md mục 4.2).
import { type Appearance, type CharacterSummary, StoredAppearanceSchema } from '@dw/shared';
import type { Character, Prisma } from '@prisma/client';

export const CHARACTER_SUMMARY_SELECT = {
  id: true,
  name: true,
  race: true,
  level: true,
  appearance: true,
  mapId: true,
  createdAt: true,
} as const satisfies Prisma.CharacterSelect;

export type CharacterSummaryRow = Pick<Character, keyof typeof CHARACTER_SUMMARY_SELECT>;

/**
 * JSON trong DB → `Appearance` dạng wire; dữ liệu hỏng → throw Error thường (500 INTERNAL, log mức error kèm id nhân
 * vật và đường dẫn trường hỏng), không đoán giá trị. Không ném ZodError thô: filter coi ZodError là lỗi đầu vào của
 * client (400 VALIDATION_FAILED), còn đây là lỗi dữ liệu phía server.
 */
export function toWireAppearance(stored: Prisma.JsonValue, characterId = 'unknown'): Appearance {
  const parsed = StoredAppearanceSchema.safeParse(stored);
  if (!parsed.success) {
    const paths = parsed.error.issues.map((issue) => issue.path.join('.') || '(gốc)').join(', ');
    throw new Error(`characters.appearance hỏng (id ${characterId}): ${paths}`);
  }
  const a = parsed.data;
  return { gender: a.gender, hairStyle: a.hairStyle, hairColor: a.hairColor, outfitColor: a.outfitColor };
}

export function toCharacterSummary(row: CharacterSummaryRow): CharacterSummary {
  return {
    id: row.id,
    name: row.name,
    race: row.race,
    level: row.level,
    appearance: toWireAppearance(row.appearance, row.id),
    mapId: row.mapId,
    createdAt: row.createdAt.toISOString(),
  };
}
