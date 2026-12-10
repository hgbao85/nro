export { buildStarterCharacter, type StarterCharacterInput } from './character-factory';
export { CHARACTER_SUMMARY_SELECT, toCharacterSummary, toWireAppearance } from './character.mapper';
export { CharacterModule } from './character.module';
export { CharacterPersistenceService } from './character-persistence.service';
export { CharacterRepository, isUuid } from './character.repository';
export {
  CHARACTER_PLAY_SELECT,
  type CharacterPlayRow,
  type CharacterRuntimeSnapshot,
  type OfflineVitals,
  type OfflineVitalsInput,
  type PlayLoad,
  runtimeSnapshotLogFields,
  toDbFacing,
  toWireFacing,
} from './character-runtime';
export { CharacterService, type RequestMeta } from './character.service';
export { loadStarterSpawn, type StarterSpawn, starterSpawn } from './starter-spawn';
