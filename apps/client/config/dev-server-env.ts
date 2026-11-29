// Cổng của Vite dev server và đích proxy /api, /socket.io (ARCHITECTURE.md mục 15.1, 15.4; D-17).
// Đọc cùng nguồn với server: biến của tiến trình > `apps/server/.env` > mặc định dev. Giống
// `process.loadEnvFile` mà server dùng, một biến đã có trong tiến trình (kể cả rỗng) không bị file ghi đè;
// giống `loadConfig` của server, giá trị rỗng hoặc chỉ có khoảng trắng nghĩa là dùng mặc định.
// Chỉ đọc file, không ghi vào process.env.
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export const DEFAULT_SERVER_PORT = 3000;
export const DEFAULT_CLIENT_PORT = 5173;

export interface DevServerPorts {
  /** Cổng server NestJS (`PORT`), đích proxy. */
  serverPort: number;
  /** Cổng Vite (`CLIENT_PORT`). */
  clientPort: number;
}

type EnvSource = Readonly<Record<string, string | undefined>>;

/** Nội dung `apps/server/.env` dạng khoá → giá trị; file không tồn tại thì trả {}. */
export function readServerEnvFile(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return parseEnv(readFileSync(file, 'utf8')) as Record<string, string>;
}

function pick(name: string, processEnv: EnvSource, fileEnv: EnvSource): string | undefined {
  const raw = Object.hasOwn(processEnv, name) ? processEnv[name] : fileEnv[name];
  const value = raw?.trim();
  return value === undefined || value === '' ? undefined : value;
}

function toPort(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65_535) {
    throw new Error(
      `${name}="${value}" không phải cổng hợp lệ (1–65535). Sửa trong apps/server/.env hoặc env của shell.`,
    );
  }
  return port;
}

export function resolveDevServerPorts(processEnv: EnvSource, fileEnv: EnvSource): DevServerPorts {
  return {
    serverPort: toPort('PORT', pick('PORT', processEnv, fileEnv), DEFAULT_SERVER_PORT),
    clientPort: toPort('CLIENT_PORT', pick('CLIENT_PORT', processEnv, fileEnv), DEFAULT_CLIENT_PORT),
  };
}
