// Gọi REST trực tiếp (qua proxy Vite như trình duyệt) để chuẩn bị dữ liệu và kiểm phía server (PROTOCOL.md mục 10.5).
// Request từ APIRequestContext không gửi `Origin`, nên chỉ dùng cho route "kiểm Origin nếu có" hoặc Bearer.
import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { Appearance, Race } from '../../packages/shared/src/protocol/payloads';
import { errorCodeOf, isRecord, readArray, readRecord, readString } from './json';
import type { TestAccount } from './unique';

export interface CreatedCharacter {
  id: string;
  name: string;
  race: string;
  gender: string;
}

async function jsonOf(res: APIResponse): Promise<unknown> {
  const text = await res.text();
  return text === '' ? null : (JSON.parse(text) as unknown);
}

async function expectStatus(res: APIResponse, status: number, what: string): Promise<unknown> {
  const body = await jsonOf(res);
  expect(res.status(), `${what}: HTTP ${res.status()} ${errorCodeOf(body) ?? ''}`).toBe(status);
  return body;
}

export async function getTerms(request: APIRequestContext): Promise<{ version: string; contentMarkdown: string }> {
  const body = await expectStatus(await request.get('/api/public/terms'), 200, 'GET /api/public/terms');
  return { version: readString(body, 'version'), contentMarkdown: readString(body, 'contentMarkdown') };
}

export interface StatusAnnouncement {
  kind: string;
  title: string;
  body: string;
}

export async function getPublicStatus(
  request: APIRequestContext,
): Promise<{ maintenanceActive: boolean; announcements: StatusAnnouncement[]; cacheControl: string }> {
  const res = await request.get('/api/public/status');
  const body = await expectStatus(res, 200, 'GET /api/public/status');
  const maintenance = readRecord(body, 'maintenance');
  const announcements = readArray(body, 'announcements').map((a) => ({
    kind: readString(a, 'kind'),
    title: readString(a, 'title'),
    body: readString(a, 'body'),
  }));
  return {
    maintenanceActive: maintenance.active === true,
    announcements,
    cacheControl: res.headers()['cache-control'] ?? '',
  };
}

/**
 * Đăng ký qua API (đăng ký xong là đăng nhập luôn, 201 AuthResponse) → access token. `timeoutMs` cho spec chạy kèm
 * cảnh game nặng (băm argon2 trên máy đang bận có thể vượt hạn mặc định 15 s của request).
 */
export async function registerViaApi(
  request: APIRequestContext,
  account: TestAccount,
  timeoutMs?: number,
): Promise<string> {
  const terms = await getTerms(request);
  const res = await request.post('/api/auth/register', {
    data: { ...account, acceptTerms: true, termsVersion: terms.version },
    ...(timeoutMs !== undefined ? { timeout: timeoutMs } : {}),
  });
  const body = await expectStatus(res, 201, 'POST /api/auth/register');
  return readString(body, 'accessToken');
}

/** Đăng nhập qua API (một phiên riêng, không đụng phiên của trang) → access token. */
export async function loginViaApi(request: APIRequestContext, login: string, password: string): Promise<string> {
  const res = await request.post('/api/auth/login', { data: { login, password, rememberMe: false } });
  const body = await expectStatus(res, 200, 'POST /api/auth/login');
  return readString(body, 'accessToken');
}

export const DEFAULT_APPEARANCE: Appearance = { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 };

function toCreated(value: unknown): CreatedCharacter {
  const appearance = readRecord(value, 'appearance');
  return {
    id: readString(value, 'id'),
    name: readString(value, 'name'),
    race: readString(value, 'race'),
    gender: readString(appearance, 'gender'),
  };
}

export async function createCharacterViaApi(
  request: APIRequestContext,
  token: string,
  name: string,
  race: Race = 'HUMAN',
  appearance: Appearance = DEFAULT_APPEARANCE,
): Promise<CreatedCharacter> {
  const res = await request.post('/api/characters', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name, race, appearance },
  });
  const body = await expectStatus(res, 201, 'POST /api/characters');
  return toCreated(readRecord(body, 'character'));
}

export async function listCharactersViaApi(
  request: APIRequestContext,
  token: string,
): Promise<{ characters: CreatedCharacter[]; maxCharacters: number }> {
  const res = await request.get('/api/characters', { headers: { Authorization: `Bearer ${token}` } });
  const body = await expectStatus(res, 200, 'GET /api/characters');
  const max = isRecord(body) ? body.maxCharacters : undefined;
  if (typeof max !== 'number') throw new Error('Thiếu maxCharacters trong GET /api/characters');
  return { characters: readArray(body, 'characters').map(toCreated), maxCharacters: max };
}
