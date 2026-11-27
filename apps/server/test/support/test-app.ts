// Dựng app NestJS thật cho integration test: cùng createApp()/configureApp() với main.ts, cấu hình từ
// loadConfig() ở NODE_ENV=test (DATABASE_URL_TEST, Redis /1) cộng phần ghi đè của từng test (D-17).
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ModuleImports } from '../../src/app.module';
import { createApp } from '../../src/app.factory';
import type { AppConfig } from '../../src/infra/config/app-config';
import { loadConfig } from '../../src/infra/config/load-config';

export interface TestApp {
  app: NestExpressApplication;
  config: AppConfig;
  close: () => Promise<void>;
}

export function testConfig(overrides: Readonly<Record<string, string>> = {}): AppConfig {
  return loadConfig({ ...process.env, LOG_LEVEL: 'silent', ...overrides, NODE_ENV: 'test' });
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
