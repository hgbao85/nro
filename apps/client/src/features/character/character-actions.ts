// Thao tác nhân vật qua REST (PROTOCOL.md mục 10.5) và cập nhật character-store. Server cấp chỉ số gốc theo races.ts;
// client chỉ gửi tên, tộc, ngoại hình (server authoritative).
import type { CharacterSummary, CreateCharacterRequest } from '@dw/shared';
import { api } from '../../net/clients';
import { characterStore } from '../../state/character-store';

export async function loadCharacters(): Promise<readonly CharacterSummary[]> {
  const { characters, maxCharacters } = await api.listCharacters();
  characterStore.getState().setList(characters, maxCharacters);
  return characters;
}

export async function createCharacter(body: CreateCharacterRequest): Promise<CharacterSummary> {
  const character = await api.createCharacter(body);
  characterStore.getState().addCharacter(character);
  return character;
}

export async function deleteCharacter(id: string, confirmName: string): Promise<void> {
  await api.deleteCharacter(id, { confirmName });
  characterStore.getState().removeCharacter(id);
}
