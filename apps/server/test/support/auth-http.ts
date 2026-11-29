// Tiện ích HTTP cho integration test auth (PROTOCOL.md mục 10.4–10.5): tài khoản ngẫu nhiên, đăng ký/đăng nhập,
// đọc cookie `dw_rt` từ Set-Cookie, refresh/logout với `Origin` hợp lệ (A-46).
import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Response } from 'supertest';
import { TERMS_VERSION } from '../../prisma/seed';

export const TEST_ORIGIN = 'http://localhost:5173';
export const TEST_PASSWORD = 'correct-horse-42';

/** Ngưỡng rộng để các test không vướng rate limit; test rate limit tự dựng app với ngưỡng nhỏ. */
export const RELAXED_AUTH_ENV: Readonly<Record<string, string>> = {
  RL_REGISTER_PER_HOUR_PER_IP: '10000',
  RL_LOGIN_PER_10MIN_PER_IP: '10000',
  RL_REFRESH_PER_MIN_PER_IP: '10000',
  RL_FORGOT_PER_HOUR_PER_IP: '10000',
  RL_FORGOT_PER_HOUR_PER_EMAIL: '10000',
  RL_RESET_PER_HOUR_PER_IP: '10000',
  RL_API_PER_MIN_PER_IP: '100000',
};

export interface TestUser {
  username: string;
  email: string;
  password: string;
}

/** username 4–20 ký tự [a-z0-9_]; email riêng mỗi lần để không đụng dữ liệu của test khác. */
export function newUser(prefix = 'u'): TestUser {
  const tag = randomBytes(5).toString('hex');
  return { username: `${prefix}_${tag}`.slice(0, 20), email: `${prefix}.${tag}@example.test`, password: TEST_PASSWORD };
}

export const registerBody = (user: TestUser, termsVersion: string = TERMS_VERSION): Record<string, unknown> => ({
  username: user.username,
  email: user.email,
  password: user.password,
  acceptTerms: true,
  termsVersion,
});

export const http = (app: NestExpressApplication) => request(app.getHttpServer());

export function register(app: NestExpressApplication, user: TestUser): Promise<Response> {
  return http(app).post('/api/auth/register').send(registerBody(user));
}

export function login(
  app: NestExpressApplication,
  loginValue: string,
  password: string = TEST_PASSWORD,
  rememberMe = false,
): Promise<Response> {
  return http(app).post('/api/auth/login').send({ login: loginValue, password, rememberMe });
}

export function refresh(app: NestExpressApplication, token: string | null, origin: string | null = TEST_ORIGIN) {
  const req = http(app).post('/api/auth/refresh');
  if (origin !== null) req.set('Origin', origin);
  if (token !== null) req.set('Cookie', `dw_rt=${token}`);
  return req;
}

export function logout(app: NestExpressApplication, token: string | null, origin: string | null = TEST_ORIGIN) {
  const req = http(app).post('/api/auth/logout');
  if (origin !== null) req.set('Origin', origin);
  if (token !== null) req.set('Cookie', `dw_rt=${token}`);
  return req;
}

/** Dòng Set-Cookie của `dw_rt` (undefined nếu phản hồi không đặt cookie). */
export function refreshSetCookie(res: Response): string | undefined {
  const raw: unknown = res.headers['set-cookie'];
  const lines = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? [raw] : [];
  return lines.find((line) => line.startsWith('dw_rt='));
}

/** Giá trị token trong Set-Cookie `dw_rt=<token>; ...`; throw nếu thiếu hoặc rỗng. */
export function refreshTokenOf(res: Response): string {
  const line = refreshSetCookie(res);
  const value = line?.slice('dw_rt='.length).split(';')[0] ?? '';
  if (value.length === 0) throw new Error(`thiếu cookie dw_rt (status ${res.status})`);
  return value;
}

export const sidOf = (token: string): string => token.split('.')[1] ?? '';
export const genOf = (token: string): number => Number(token.split('.')[2]);

/** Đăng ký rồi trả token truy cập + refresh của phiên đăng ký (cookie phiên). */
export async function registered(
  app: NestExpressApplication,
  user: TestUser = newUser(),
): Promise<{ user: TestUser; accountId: string; accessToken: string; refreshToken: string }> {
  const res = await register(app, user);
  if (res.status !== 201) throw new Error(`đăng ký thất bại ${res.status} ${JSON.stringify(res.body)}`);
  const body = res.body as { accessToken: string; account: { id: string } };
  return { user, accountId: body.account.id, accessToken: body.accessToken, refreshToken: refreshTokenOf(res) };
}

export function errorCodeOf(res: Response): string | undefined {
  const body = res.body as { error?: { code?: unknown } } | undefined;
  return typeof body?.error?.code === 'string' ? body.error.code : undefined;
}
