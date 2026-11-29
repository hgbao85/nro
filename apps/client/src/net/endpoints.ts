// Các endpoint REST GĐ1 (PROTOCOL.md mục 10.5) dưới dạng hàm có kiểu. Body gửi đi đã được form validate bằng
// schema zod của @dw/shared; server vẫn validate lại (server authoritative).
import type {
  AuthResponse,
  CharacterListResponse,
  CharacterSummary,
  CreateCharacterRequest,
  DeleteCharacterRequest,
  ForgotPasswordRequest,
  LoginRequest,
  PublicStatusResponse,
  RegisterRequest,
  ResetPasswordRequest,
  TermsResponse,
} from '@dw/shared';
import type { ApiClient } from './api-client';
import type { AuthClient } from './auth-client';
import { ApiRequestError, type HttpResponse } from './http';
import {
  readAuthResponse,
  readCharacterList,
  readCreatedCharacter,
  readPublicStatus,
  readTerms,
} from './response-guards';

function expectBody<T>(res: HttpResponse, read: (body: unknown) => T | null): T {
  const value = read(res.body);
  if (value === null) throw new ApiRequestError('BAD_RESPONSE', res.status);
  return value;
}

export function createApi(client: ApiClient, auth: AuthClient) {
  return {
    async login(body: LoginRequest): Promise<AuthResponse> {
      const res = await client.request({ method: 'POST', path: '/api/auth/login', body });
      const value = expectBody(res, readAuthResponse);
      auth.acceptAuthResponse(value);
      return value;
    },

    async register(body: RegisterRequest): Promise<AuthResponse> {
      const res = await client.request({ method: 'POST', path: '/api/auth/register', body });
      const value = expectBody(res, readAuthResponse);
      auth.acceptAuthResponse(value); // đăng ký xong là đăng nhập luôn
      return value;
    },

    async forgotPassword(body: ForgotPasswordRequest): Promise<void> {
      await client.request({ method: 'POST', path: '/api/auth/forgot-password', body });
    },

    async resetPassword(body: ResetPasswordRequest): Promise<void> {
      await client.request({ method: 'POST', path: '/api/auth/reset-password', body });
    },

    /** Thu hồi phiên ở server (luôn 204) rồi xoá token trong RAM. */
    async logout(): Promise<void> {
      await client.request({ method: 'POST', path: '/api/auth/logout', auth: 'optional' });
      auth.clearAccessToken();
    },

    async getStatus(): Promise<PublicStatusResponse> {
      return expectBody(await client.request({ method: 'GET', path: '/api/public/status' }), readPublicStatus);
    },

    async getTerms(): Promise<TermsResponse> {
      return expectBody(await client.request({ method: 'GET', path: '/api/public/terms' }), readTerms);
    },

    async listCharacters(): Promise<CharacterListResponse> {
      const res = await client.request({ method: 'GET', path: '/api/characters', auth: 'required' });
      return expectBody(res, readCharacterList);
    },

    async createCharacter(body: CreateCharacterRequest): Promise<CharacterSummary> {
      const res = await client.request({ method: 'POST', path: '/api/characters', body, auth: 'required' });
      return expectBody(res, readCreatedCharacter);
    },

    async deleteCharacter(id: string, body: DeleteCharacterRequest): Promise<void> {
      const path = `/api/characters/${encodeURIComponent(id)}`;
      await client.request({ method: 'DELETE', path, body, auth: 'required' });
    },
  };
}

export type Api = ReturnType<typeof createApi>;
