// Tạo và cấu hình ứng dụng NestJS (express) — dùng chung cho main.ts và integration test.
// helmet, CORS theo CORS_ORIGINS (D-06), cookie-parser, body JSON ≤ 16 KB (PROTOCOL.md mục 10.1),
// prefix /api trừ GET /health (D-19), filter lỗi global, shutdown hooks (ARCHITECTURE.md mục 8.6, 14).
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule, type ModuleImports } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { bodyParserErrorHandler } from './common/http/body-parser-error.middleware';
import type { AppConfig } from './infra/config/app-config';

export const API_PREFIX = 'api';
export const JSON_BODY_LIMIT = '16kb';

export interface CreateAppOptions {
  /** Module bổ sung (test dùng để gắn controller thử). */
  imports?: ModuleImports;
}

export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.useLogger(app.get(Logger));
  app.set('trust proxy', false); // GĐ1 không tin X-Forwarded-For (AR-17)
  app.disable('x-powered-by');
  app.use(helmet());
  app.enableCors({
    origin: [...config.CORS_ORIGINS],
    credentials: true,
    methods: ['GET', 'POST', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Retry-After'], // client đọc được Retry-After của 429 khi khác origin (PROTOCOL.md mục 11.5)
    maxAge: 600,
  });
  app.use(cookieParser());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.use(bodyParserErrorHandler); // 413 PAYLOAD_TOO_LARGE / 400 INVALID_JSON trước khi tới router
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'health', method: RequestMethod.GET }] });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}

export async function createApp(config: AppConfig, options: CreateAppOptions = {}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config, options.imports), {
    bodyParser: false, // body-parser JSON đăng ký ở configureApp với giới hạn 16 KB
    bufferLogs: true,
    abortOnError: false,
  });
  configureApp(app, config);
  return app;
}
