// Kiểu cấu hình có kiểu dùng khắp server và token DI tương ứng (ARCHITECTURE.md mục 5, `infra/config`).
import { Inject } from '@nestjs/common';
import type { ParsedEnv } from './env.schema';

export type AppConfig = Readonly<
  Omit<ParsedEnv, 'CORS_ORIGINS'> & {
    CORS_ORIGINS: readonly string[];
    /** `version` trong apps/server/package.json; dùng cho log và `GET /health`. */
    APP_VERSION: string;
    isDevelopment: boolean;
    isTest: boolean;
    isProduction: boolean;
  }
>;

export const APP_CONFIG = Symbol('APP_CONFIG');

/** `constructor(@InjectConfig() private readonly config: AppConfig)` */
export const InjectConfig = (): ReturnType<typeof Inject> => Inject(APP_CONFIG);
