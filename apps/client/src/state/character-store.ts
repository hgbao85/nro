// Danh sách nhân vật của tài khoản và nhân vật đang chọn (ARCHITECTURE.md mục 6.3). `selectedId` là nhân vật
// mà socket game (M3) dùng làm `characterId` khi handshake.
import type { CharacterSummary } from '@dw/shared';
import { MAX_CHARACTERS_PER_ACCOUNT } from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';

export interface CharacterState {
  characters: readonly CharacterSummary[];
  maxCharacters: number;
  /** true sau lần tải danh sách thành công đầu tiên của phiên. */
  loaded: boolean;
  selectedId: string | null;
}

export interface CharacterActions {
  setList(characters: readonly CharacterSummary[], maxCharacters: number): void;
  addCharacter(character: CharacterSummary): void;
  removeCharacter(id: string): void;
  select(id: string | null): void;
  reset(): void;
}

export type CharacterStoreState = CharacterState & CharacterActions;
export type CharacterStore = StoreApi<CharacterStoreState>;

const INITIAL: CharacterState = {
  characters: [],
  maxCharacters: MAX_CHARACTERS_PER_ACCOUNT, // server trả giá trị thật trong `maxCharacters` (env, D-15)
  loaded: false,
  selectedId: null,
};

/** Giữ lựa chọn cũ nếu nhân vật đó còn, không thì chọn nhân vật đầu tiên. */
function keepSelection(characters: readonly CharacterSummary[], selectedId: string | null): string | null {
  if (selectedId !== null && characters.some((c) => c.id === selectedId)) return selectedId;
  return characters[0]?.id ?? null;
}

export function createCharacterStore(): CharacterStore {
  return createStore<CharacterStoreState>()((set) => ({
    ...INITIAL,
    setList: (characters, maxCharacters) =>
      set((s) => ({ characters, maxCharacters, loaded: true, selectedId: keepSelection(characters, s.selectedId) })),
    addCharacter: (character) => set((s) => ({ characters: [...s.characters, character], selectedId: character.id })),
    removeCharacter: (id) =>
      set((s) => {
        const characters = s.characters.filter((c) => c.id !== id);
        return { characters, selectedId: keepSelection(characters, s.selectedId === id ? null : s.selectedId) };
      }),
    select: (selectedId) => set({ selectedId }),
    reset: () => set({ ...INITIAL }),
  }));
}

export const characterStore = createCharacterStore();
