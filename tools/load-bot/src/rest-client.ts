// REST tối thiểu của bot tải (PROTOCOL.md mục 10.5): health, metrics dev, đăng ký, đăng nhập, nhân vật, đăng xuất.
// Dùng fetch của Node 22, mỗi request có hạn chờ. Lỗi trả về `RestError` mang HTTP status và mã lỗi của server; thông
// báo không bao giờ chứa body request (mật khẩu).
import { DevMetricsResponseSchema, REFRESH_COOKIE_NAME } from '@dw/shared';
import { z } from 'zod';

export const REQUEST_TIMEOUT_MS = 15_000;

export class RestError extends Error {
  override readonly name = 'RestError';
  constructor(
    readonly what: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(`${what}: HTTP ${status}${code === null ? '' : ` ${code}`}`);
  }
}

const ErrorEnvelopeSchema = z.object({ error: z.object({ code: z.string() }).passthrough() }).passthrough();
const AuthSchema = z.object({ accessToken: z.string().min(1) }).passthrough();
const TermsSchema = z.object({ version: z.string().min(1) }).passthrough();
export const CharacterSchema = z.object({ id: z.string(), name: z.string(), mapId: z.string() }).passthrough();
const CharacterListSchema = z.object({ characters: z.array(CharacterSchema) }).passthrough();
const CreatedSchema = z.object({ character: CharacterSchema }).passthrough();
const HealthSchema = z.object({ status: z.string(), version: z.string() }).passthrough();

export type CharacterBrief = z.infer<typeof CharacterSchema>;
/** Phản hồi `GET /api/dev/metrics` sau khi kiểm bằng zod (`clients` có thể vắng khi không hỏi `?clients=1`). */
export type DevMetrics = z.infer<typeof DevMetricsResponseSchema>;

export interface LoginResult {
  accessToken: string;
  /** Cookie `dw_rt=…` để đăng xuất cuối lượt; null nếu server không đặt. */
  refreshCookie: string | null;
}

export interface Appearance {
  gender: 'MALE' | 'FEMALE';
  hairStyle: number;
  hairColor: number;
  outfitColor: number;
}

function refreshCookieOf(res: Response): string | null {
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(';')[0]?.trim() ?? '';
    if (pair.startsWith(`${REFRESH_COOKIE_NAME}=`) && pair.length > REFRESH_COOKIE_NAME.length + 1) return pair;
  }
  return null;
}

export class RestClient {
  constructor(
    readonly baseUrl: string,
    private readonly timeoutMs = REQUEST_TIMEOUT_MS,
  ) {}

  private async send(what: string, path: string, init: RequestInit): Promise<Response> {
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
    if (res.ok) return res;
    let code: string | null = null;
    try {
      const parsed = ErrorEnvelopeSchema.safeParse(await res.json());
      if (parsed.success) code = parsed.data.error.code;
    } catch {
      // body không phải JSON: chỉ còn HTTP status
    }
    throw new RestError(what, res.status, code);
  }

  private async json<T>(what: string, path: string, schema: z.ZodType<T>, init: RequestInit = {}): Promise<T> {
    const res = await this.send(what, path, init);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new RestError(`${what}: phản hồi sai dạng`, res.status, null);
    return parsed.data;
  }

  /** `GET /health` → version của server (200 mới coi là sống). */
  async health(): Promise<string> {
    return (await this.json('GET /health', '/health', HealthSchema)).version;
  }

  async devMetrics(withClients: boolean): Promise<DevMetrics> {
    const path = `/api/dev/metrics${withClients ? '?clients=1' : ''}`;
    return this.json('GET /api/dev/metrics', path, DevMetricsResponseSchema);
  }

  async login(login: string, password: string): Promise<LoginResult> {
    const res = await this.send('POST /api/auth/login', '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password, rememberMe: false }),
    });
    const parsed = AuthSchema.safeParse(await res.json());
    if (!parsed.success) throw new RestError('POST /api/auth/login: phản hồi sai dạng', res.status, null);
    return { accessToken: parsed.data.accessToken, refreshCookie: refreshCookieOf(res) };
  }

  async termsVersion(): Promise<string> {
    return (await this.json('GET /api/public/terms', '/api/public/terms', TermsSchema)).version;
  }

  async register(username: string, email: string, password: string, termsVersion: string): Promise<LoginResult> {
    const res = await this.send('POST /api/auth/register', '/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password, acceptTerms: true, termsVersion }),
    });
    const parsed = AuthSchema.safeParse(await res.json());
    if (!parsed.success) throw new RestError('POST /api/auth/register: phản hồi sai dạng', res.status, null);
    return { accessToken: parsed.data.accessToken, refreshCookie: refreshCookieOf(res) };
  }

  async listCharacters(token: string): Promise<CharacterBrief[]> {
    const body = await this.json('GET /api/characters', '/api/characters', CharacterListSchema, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return body.characters;
  }

  async createCharacter(token: string, name: string, appearance: Appearance): Promise<CharacterBrief> {
    const body = await this.json('POST /api/characters', '/api/characters', CreatedSchema, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, race: 'HUMAN', appearance }),
    });
    return body.character;
  }

  async deleteCharacter(token: string, id: string, confirmName: string): Promise<void> {
    await this.send('DELETE /api/characters/:id', `/api/characters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmName }),
    });
  }

  /** Đăng xuất phiên của cookie (Origin bắt buộc, PROTOCOL.md mục 11.5); luôn 204 khi Origin hợp lệ. */
  async logout(refreshCookie: string, origin: string): Promise<void> {
    await this.send('POST /api/auth/logout', '/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: refreshCookie, Origin: origin },
    });
  }
}
