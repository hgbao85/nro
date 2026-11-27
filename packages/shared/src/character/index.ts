// Barrel của character/. Danh sách A đã giải mã (LIST_A_CELLS) cố ý không export ra ngoài package.
export { CHARACTER_NAME_REGEX, toCharacterName } from './name-rules';
export type { CharacterNameResult } from './name-rules';
export { foldForReservedCheck, isReservedName, RESERVED_BOT_REGEX, RESERVED_EXACT } from './reserved-names';
export * from './stats';
