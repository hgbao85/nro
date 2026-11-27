// Cấu hình nestjs-pino (ARCHITECTURE.md mục 16.1; PROTOCOL.md mục 11.6): trường chuẩn, redact token/mật khẩu/cookie,
// MỌI môi trường log JSON ra stdout (A-65). Muốn đọc dễ khi dev thì pipe ra ngoài qua pino-pretty
// (`pnpm --filter @dw/server start:pretty`, AR-23), không định dạng trong tiến trình.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RequestMethod } from '@nestjs/common';
import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../config/app-config';

export const LOG_SERVICE_NAME = 'dw-server';
export const LOG_REDACT_CENSOR = '[REDACTED]';
export const LOG_REDACT_PATHS: readonly string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.newPassword',
  'req.body.token',
  '*.accessToken',
  'handshake.auth.token',
];

type HttpRequest = IncomingMessage & { originalUrl?: string; auth?: { accountId?: string } };

/** Bỏ query string: không bao giờ log query (có thể chứa token). */
function stripQuery(url: string): string {
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

function routeOf(req: HttpRequest): string {
  return stripQuery(req.originalUrl ?? req.url ?? '');
}

function requestFields(req: HttpRequest, res: ServerResponse): Record<string, unknown> {
  const fields: Record<string, unknown> = { method: req.method, route: routeOf(req), status: res.statusCode };
  if (req.auth?.accountId !== undefined) fields.accountId = req.auth.accountId;
  return fields;
}

/** Dạng `req` sau serializer chuẩn của pino-http (pino-std-serializers). */
interface SerializedRequest {
  method?: string;
  url?: string;
  remoteAddress?: string;
}

/**
 * Thay serializer `req` mặc định (url kèm query, query, params, MỌI header): chỉ giữ method, route không query và IP.
 * Token hay khoá lỡ nằm trong query string hoặc header lạ (X-Api-Key...) không bao giờ vào log.
 */
export function serializeRequest(req: SerializedRequest): Record<string, unknown> {
  return { method: req.method, route: stripQuery(req.url ?? ''), remoteAddress: req.remoteAddress };
}

export function buildLoggerParams(config: AppConfig): Params {
  return {
    // Cú pháp path-to-regexp v8 của Nest 11 (mặc định "*" của nestjs-pino sinh cảnh báo LegacyRouteConverter).
    // Có global prefix nên middleware chỉ gắn vào /api/*: GET /health không ghi access log.
    forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
    pinoHttp: {
      level: config.LOG_LEVEL,
      base: { service: LOG_SERVICE_NAME, instance: config.GAME_INSTANCE_ID, version: config.APP_VERSION },
      redact: { paths: [...LOG_REDACT_PATHS], censor: LOG_REDACT_CENSOR },
      genReqId: (_req: IncomingMessage, res: ServerResponse) => {
        const id = randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      customAttributeKeys: { reqId: 'reqId', responseTime: 'ms' },
      // Không log header phản hồi (CSP của helmet, Set-Cookie) và không log url/query/header request (serializeRequest)
      serializers: {
        req: serializeRequest,
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      quietReqLogger: true,
      autoLogging: { ignore: (req: IncomingMessage) => req.url === '/health' },
      // 503 (Redis/DB tạm thời không sẵn sàng, bảo trì) là trạng thái vận hành đã biết: warn, không phải error
      customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) =>
        res.statusCode === 503 ? 'warn' : err !== undefined || res.statusCode >= 500 ? 'error' : 'info',
      customSuccessObject: (req: HttpRequest, res: ServerResponse, val: Record<string, unknown>) => ({
        ...val,
        ...requestFields(req, res),
      }),
      customErrorObject: (req: HttpRequest, res: ServerResponse, _err: Error, val: Record<string, unknown>) => ({
        ...val,
        ...requestFields(req, res),
      }),
      customSuccessMessage: (req: HttpRequest, res: ServerResponse, ms: number) =>
        `${req.method ?? ''} ${routeOf(req)} ${res.statusCode} ${ms}ms`,
      customErrorMessage: (req: HttpRequest, res: ServerResponse) =>
        `${req.method ?? ''} ${routeOf(req)} ${res.statusCode}`,
    },
  };
}
