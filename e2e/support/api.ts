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

/**
 * Hạn mặc định của một request chuẩn bị dữ liệu (QA-P1-12, A-349): trên máy 100 % CPU server có lúc trả lời một GET
 * đơn giản sau gần 10 s và đăng nhập (băm mật khẩu) sau hơn 30 s. Đây là giới hạn chống treo của bước chuẩn bị,
 * không phải phép đo.
 */
export const PRECONDITION_TIMEOUT_MS = 90_000;

export async function getTerms(
  request: APIRequestContext,
  timeoutMs: number = PRECONDITION_TIMEOUT_MS,
): Promise<{ version: string; contentMarkdown: string }> {
  const res = await request.get('/api/public/terms', { timeout: timeoutMs });
  const body = await expectStatus(res, 200, 'GET /api/public/terms');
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
  const res = await request.get('/api/public/status', { timeout: PRECONDITION_TIMEOUT_MS });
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

/** Lần thử tối đa khi server trả 503 lúc chuẩn bị dữ liệu (máy bận: giao dịch DB quá hạn chờ, ARCHITECTURE mục 11.3). */
const PRECONDITION_ATTEMPTS = 4;
const RETRY_PAUSE_MS = 2_000;

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gửi lại `send()` khi server trả 503 `SERVICE_UNAVAILABLE` (giao dịch bị huỷ nên chưa ghi gì, gửi lại an toàn).
 * Chỉ dùng để CHUẨN BỊ dữ liệu cho test khác (không phải hành vi đang kiểm); mã khác 503 trả ngay cho người gọi.
 */
async function retryOn503(send: () => Promise<APIResponse>): Promise<APIResponse> {
  let res = await send();
  for (let attempt = 1; attempt < PRECONDITION_ATTEMPTS && res.status() === 503; attempt += 1) {
    await pause(RETRY_PAUSE_MS * attempt);
    res = await send();
  }
  return res;
}

/**
 * Đăng ký qua API (đăng ký xong là đăng nhập luôn, 201 AuthResponse) → access token. `timeoutMs` (cho cả lần đọc điều
 * khoản và lần đăng ký) dành cho spec chạy kèm cảnh game nặng: máy bận 100 % có thể vượt hạn mặc định 15 s. Server trả
 * 503 (máy bận) thì gửi lại; lần gửi lại gặp 409 (lần trước thực ra đã tạo) thì đăng nhập để lấy token.
 */
export async function registerViaApi(
  request: APIRequestContext,
  account: TestAccount,
  timeoutMs: number = PRECONDITION_TIMEOUT_MS,
): Promise<string> {
  const terms = await getTerms(request, timeoutMs);
  let attempts = 0;
  const res = await retryOn503(() => {
    attempts += 1;
    return request.post('/api/auth/register', {
      data: { ...account, acceptTerms: true, termsVersion: terms.version },
      timeout: timeoutMs,
    });
  });
  if (attempts > 1 && res.status() === 409) {
    return loginViaApi(request, account.username, account.password, timeoutMs);
  }
  const body = await expectStatus(res, 201, 'POST /api/auth/register');
  return readString(body, 'accessToken');
}

/** Đăng nhập qua API (một phiên riêng, không đụng phiên của trang) → access token. */
export async function loginViaApi(
  request: APIRequestContext,
  login: string,
  password: string,
  timeoutMs: number = PRECONDITION_TIMEOUT_MS,
): Promise<string> {
  const res = await retryOn503(() =>
    request.post('/api/auth/login', { data: { login, password, rememberMe: false }, timeout: timeoutMs }),
  );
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
  options: { race?: Race; appearance?: Appearance; timeoutMs?: number } = {},
): Promise<CreatedCharacter> {
  const send = () =>
    request.post('/api/characters', {
      headers: { Authorization: `Bearer ${token}` },
      data: { name, race: options.race ?? 'HUMAN', appearance: options.appearance ?? DEFAULT_APPEARANCE },
      timeout: options.timeoutMs ?? PRECONDITION_TIMEOUT_MS,
    });
  let attempts = 0;
  const res = await retryOn503(() => {
    attempts += 1;
    return send();
  });
  if (attempts > 1 && res.status() === 409) {
    // Lần trước thực ra đã tạo (503 tới sau khi ghi): lấy nhân vật cùng tên.
    const existing = (await listCharactersViaApi(request, token)).characters.find((c) => c.name === name);
    if (existing !== undefined) return existing;
  }
  const body = await expectStatus(res, 201, 'POST /api/characters');
  return toCreated(readRecord(body, 'character'));
}

export async function listCharactersViaApi(
  request: APIRequestContext,
  token: string,
): Promise<{ characters: CreatedCharacter[]; maxCharacters: number }> {
  const res = await request.get('/api/characters', {
    headers: { Authorization: `Bearer ${token}` },
    timeout: PRECONDITION_TIMEOUT_MS,
  });
  const body = await expectStatus(res, 200, 'GET /api/characters');
  const max = isRecord(body) ? body.maxCharacters : undefined;
  if (typeof max !== 'number') throw new Error('Thiếu maxCharacters trong GET /api/characters');
  return { characters: readArray(body, 'characters').map(toCreated), maxCharacters: max };
}
