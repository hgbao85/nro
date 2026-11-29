// Kiểm hình dạng phản hồi REST của server (PROTOCOL.md mục 10.3, 10.5) trước khi dùng: body là `unknown`,
// không ép kiểu mù. Phần có schema zod trong @dw/shared (Appearance, Race) dùng lại schema đó.
import type {
  AccountDto,
  AccountRole,
  AnnouncementDto,
  AuthResponse,
  CharacterListResponse,
  CharacterSummary,
  PublicStatusResponse,
  TermsResponse,
} from '@dw/shared';
import { AppearanceSchema, RaceSchema } from '@dw/shared';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

const ROLES: readonly AccountRole[] = ['PLAYER', 'MODERATOR', 'GM', 'ADMIN'];
const isRole = (v: unknown): v is AccountRole => ROLES.some((r) => r === v);

function readList<T>(v: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(v)) return null;
  const out: T[] = [];
  for (const item of v) {
    const parsed = read(item);
    if (parsed === null) return null;
    out.push(parsed);
  }
  return out;
}

export function readAccount(v: unknown): AccountDto | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.username) || !isStr(v.email) || !isRole(v.role)) return null;
  return { id: v.id, username: v.username, email: v.email, role: v.role };
}

export function readAuthResponse(v: unknown): AuthResponse | null {
  if (!isObj(v) || !isStr(v.accessToken) || v.accessToken.length === 0) return null;
  const account = readAccount(v.account);
  return account === null ? null : { accessToken: v.accessToken, account };
}

export function readCharacter(v: unknown): CharacterSummary | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.name) || !isNum(v.level) || !isStr(v.mapId) || !isStr(v.createdAt)) {
    return null;
  }
  const race = RaceSchema.safeParse(v.race);
  const appearance = AppearanceSchema.safeParse(v.appearance);
  if (!race.success || !appearance.success) return null;
  return {
    id: v.id,
    name: v.name,
    race: race.data,
    level: v.level,
    appearance: appearance.data,
    mapId: v.mapId,
    createdAt: v.createdAt,
  };
}

export function readCharacterList(v: unknown): CharacterListResponse | null {
  if (!isObj(v) || !isNum(v.maxCharacters)) return null;
  const characters = readList(v.characters, readCharacter);
  return characters === null ? null : { characters, maxCharacters: v.maxCharacters };
}

export function readCreatedCharacter(v: unknown): CharacterSummary | null {
  return isObj(v) ? readCharacter(v.character) : null;
}

function readAnnouncement(v: unknown): AnnouncementDto | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.title) || !isStr(v.body)) return null;
  if (v.kind !== 'MAINTENANCE' && v.kind !== 'EVENT') return null;
  if (!isStrOrNull(v.startsAt) || !isStrOrNull(v.endsAt)) return null;
  return { id: v.id, kind: v.kind, title: v.title, body: v.body, startsAt: v.startsAt, endsAt: v.endsAt };
}

export function readPublicStatus(v: unknown): PublicStatusResponse | null {
  if (!isObj(v) || !isObj(v.maintenance)) return null;
  const m = v.maintenance;
  if (typeof m.active !== 'boolean' || !isStrOrNull(m.message) || !isStrOrNull(m.startsAt) || !isStrOrNull(m.endsAt)) {
    return null;
  }
  const announcements = readList(v.announcements, readAnnouncement);
  if (announcements === null || !isNum(v.serverTime) || !isNum(v.protocolVersion) || !isStr(v.minClientVersion)) {
    return null;
  }
  return {
    maintenance: { active: m.active, message: m.message, startsAt: m.startsAt, endsAt: m.endsAt },
    announcements,
    serverTime: v.serverTime,
    protocolVersion: v.protocolVersion,
    minClientVersion: v.minClientVersion,
  };
}

export function readTerms(v: unknown): TermsResponse | null {
  if (!isObj(v) || !isStr(v.version) || v.version.length === 0 || !isStr(v.contentMarkdown)) return null;
  return { version: v.version, contentMarkdown: v.contentMarkdown };
}
