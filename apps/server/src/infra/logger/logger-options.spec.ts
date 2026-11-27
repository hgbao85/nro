import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import pino from 'pino';
import { type Options as PinoHttpOptions, pinoHttp } from 'pino-http';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config/load-config';
import { buildLoggerParams, LOG_REDACT_CENSOR, LOG_REDACT_PATHS, LOG_SERVICE_NAME } from './logger-options';

function pinoOptionsOf(env: Record<string, string>): pino.LoggerOptions {
  const params = buildLoggerParams(loadConfig(env));
  const opts = params.pinoHttp;
  if (opts === undefined || Array.isArray(opts) || 'write' in opts) throw new Error('pinoHttp phải là object options');
  return opts as pino.LoggerOptions;
}

const PRODUCTION_ENV: Record<string, string> = {
  NODE_ENV: 'production',
  CORS_ORIGINS: 'https://game.example',
  DATABASE_URL: 'postgresql://app:pw@db:5432/dragonworld',
  REDIS_URL: 'redis://cache:6379/0',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  REFRESH_TOKEN_SECRET: 'b'.repeat(40),
  COOKIE_SECURE: 'true',
  MIN_CLIENT_VERSION: '0.1.0',
  SMTP_HOST: 'smtp.example',
  SMTP_PORT: '587',
  MAIL_FROM: 'Dragon World <no-reply@game.example>',
  PUBLIC_APP_URL: 'https://game.example',
};

/** Chạy middleware pino-http với đúng options của server trên một HTTP server thật, trả các dòng log JSON. */
async function accessLogOf(path: string, headers: Record<string, string>): Promise<string[]> {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  const opts = pinoOptionsOf({ NODE_ENV: 'test' }) as PinoHttpOptions;
  const middleware = pinoHttp(opts, sink);
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    middleware(req, res);
    res.end('ok');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { headers });
    await response.text();
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  return lines;
}

describe('buildLoggerParams', () => {
  it('trường base chuẩn: service, instance, version (ARCHITECTURE.md mục 16.1)', () => {
    const opts = pinoOptionsOf({ NODE_ENV: 'test', GAME_INSTANCE_ID: 'game-7', LOG_LEVEL: 'warn' });
    expect(opts.base).toMatchObject({ service: LOG_SERVICE_NAME, instance: 'game-7' });
    expect(opts.level).toBe('warn');
  });

  it('redact đúng danh sách PROTOCOL.md mục 11.6', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });
    const opts = pinoOptionsOf({ NODE_ENV: 'test' });
    const logger = pino({ redact: opts.redact ?? [] }, sink);
    logger.info({
      req: {
        headers: { authorization: 'Bearer abc.def', cookie: 'dw_rt=v1.x' },
        body: { password: 'p@ss', newPassword: 'n', token: 't' },
      },
      res: { headers: { 'set-cookie': 'dw_rt=v1.y' } },
      auth: { accessToken: 'jwt-token' },
      handshake: { auth: { token: 'jwt-2' } },
    });
    const out = lines.join('');
    for (const secret of ['abc.def', 'dw_rt=v1.x', 'p@ss', 'jwt-token', 'jwt-2', 'dw_rt=v1.y'])
      expect(out).not.toContain(secret);
    expect(out).toContain(LOG_REDACT_CENSOR);
    expect(LOG_REDACT_PATHS).toContain('req.headers.authorization');
  });

  it('mọi môi trường log JSON ra stdout: không có transport định dạng trong tiến trình (A-65)', () => {
    for (const NODE_ENV of ['development', 'test', 'production']) {
      const env = NODE_ENV === 'production' ? PRODUCTION_ENV : { NODE_ENV };
      expect(pinoOptionsOf(env).transport).toBeUndefined();
    }
  });

  it('access log không chứa query string hay header request (chỉ method, route, IP)', async () => {
    const lines = await accessLogOf('/api/auth/reset?token=SECRET-IN-QUERY', { 'x-api-key': 'HEADER-SECRET' });
    const out = lines.join('');
    expect(out).not.toContain('SECRET-IN-QUERY');
    expect(out).not.toContain('HEADER-SECRET');
    const entry = JSON.parse(lines.find((l) => l.includes('/api/auth/reset')) ?? '{}') as Record<string, unknown>;
    expect(entry).toMatchObject({ method: 'GET', route: '/api/auth/reset', status: 200 });
    expect(entry.req).toEqual({ method: 'GET', route: '/api/auth/reset', remoteAddress: expect.any(String) });
  });
});
