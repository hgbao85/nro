// Dựng app NestJS thật cho integration test: cùng createApp()/configureApp() với main.ts, cấu hình từ
// loadConfig() ở NODE_ENV=test (DATABASE_URL_TEST, Redis /1) cộng phần ghi đè của từng test (D-17).
// `listenTestApp` mở cổng ngẫu nhiên trên 127.0.0.1 (listen(0)) cho test socket `/game`; `devTestConfig` dựng cấu hình
// NODE_ENV=development (công cụ dev, D-16) nhưng vẫn trỏ DB `*_test` + Redis /1 (có hàng rào assert).
import type { AddressInfo } from 'node:net';
import type { MapSource } from '@dw/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ModuleImports } from '../../src/app.module';
import { createApp, type CreateAppOptions } from '../../src/app.factory';
import type { AppConfig } from '../../src/infra/config/app-config';
import { loadConfig } from '../../src/infra/config/load-config';
import { assertTestDatabaseUrl, assertTestRedisUrl, resolveTestTargets } from './test-targets';

export interface TestApp {
  app: NestExpressApplication;
  config: AppConfig;
  close: () => Promise<void>;
}

export interface ListenTestAppOptions {
  imports?: ModuleImports;
  /** Bản .tmj đã sửa (cùng MAP_IDS), xem `map-fixtures.ts`. */
  mapSources?: readonly MapSource[];
  /** Cấu hình dựng sẵn (vd. `devTestConfig`); có thì bỏ qua `overrides`. */
  config?: AppConfig;
}

export function testConfig(overrides: Readonly<Record<string, string>> = {}): AppConfig {
  return loadConfig({ ...process.env, LOG_LEVEL: 'silent', ...overrides, NODE_ENV: 'test' });
}

/** NODE_ENV=development + DEV_TOOLS (mặc định 'true') trên đúng DB/Redis của lượt test. */
export function devTestConfig(overrides: Readonly<Record<string, string>> = {}): AppConfig {
  const targets = resolveTestTargets();
  assertTestDatabaseUrl(targets.databaseUrl);
  assertTestRedisUrl(targets.redisUrl);
  return loadConfig({
    ...process.env,
    LOG_LEVEL: 'silent',
    ...overrides,
    NODE_ENV: 'development',
    DEV_TOOLS: overrides.DEV_TOOLS ?? 'true',
    DATABASE_URL: targets.databaseUrl,
    REDIS_URL: targets.redisUrl,
  });
}

export async function createTestApp(
  overrides: Readonly<Record<string, string>> = {},
  imports: ModuleImports = [],
): Promise<TestApp> {
  const config = testConfig(overrides);
  const app = await createApp(config, { imports });
  await app.init();
  return { app, config, close: () => app.close() };
}

/** createApp → `listen(0, '127.0.0.1')`; `baseUrl` = `http://127.0.0.1:{cổng}` (không có dấu / cuối). */
export async function listenTestApp(
  overrides: Readonly<Record<string, string>> = {},
  options: ListenTestAppOptions = {},
): Promise<TestApp & { baseUrl: string }> {
  const config = options.config ?? testConfig(overrides);
  const createOptions: CreateAppOptions = { imports: options.imports ?? [] };
  if (options.mapSources !== undefined) createOptions.mapSources = options.mapSources;
  const app = await createApp(config, createOptions);
  await app.listen(0, '127.0.0.1');
  const address = (app.getHttpServer() as { address(): AddressInfo | string | null }).address();
  if (address === null || typeof address === 'string') {
    await app.close();
    throw new Error('listenTestApp: không đọc được cổng');
  }
  return { app, config, baseUrl: `http://127.0.0.1:${address.port}`, close: () => app.close() };
}
