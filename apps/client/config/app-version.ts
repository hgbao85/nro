// VITE_APP_VERSION (ARCHITECTURE.md mục 15.1, PROTOCOL.md mục 2.1 và 13) = trường `version` của apps/client/package.json,
// vite.config.ts gắn vào bundle bằng `define`. Sai dạng x.y.z thì dừng build thay vì phát hành bản không so được.
import { readFileSync } from 'node:fs';

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

export function readClientVersion(packageJsonPath: string): string {
  const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  const version = typeof parsed === 'object' && parsed !== null && 'version' in parsed ? parsed.version : undefined;
  if (typeof version !== 'string' || !SEMVER_RE.test(version)) {
    throw new Error(`${packageJsonPath}: "version" phải có dạng x.y.z`);
  }
  return version;
}
