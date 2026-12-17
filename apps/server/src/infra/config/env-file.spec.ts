// NT1-02 (D-03, AR-21): thiếu `apps/server/.env` thì không nạp gì (server chạy bằng mặc định dev của loadConfig);
// có file thì nạp vào process.env nhưng biến đã có trong môi trường thắng; NODE_ENV=test không bao giờ nạp.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadEnvFileIfPresent } from './env-file';

const PROBE = 'DW_ENV_FILE_SPEC_PROBE';
const KEPT = 'DW_ENV_FILE_SPEC_KEPT';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dw-env-file-'));
});
afterEach(() => {
  Reflect.deleteProperty(process.env, PROBE);
  Reflect.deleteProperty(process.env, KEPT);
  rmSync(dir, { recursive: true, force: true });
});

const writeEnv = (): void => writeFileSync(join(dir, '.env'), `${PROBE}=from-file\n${KEPT}=from-file\n`);

describe('loadEnvFileIfPresent', () => {
  it('thư mục không có .env → null, process.env không đổi', () => {
    expect(loadEnvFileIfPresent({ NODE_ENV: 'development' }, dir)).toBeNull();
    expect(process.env[PROBE]).toBeUndefined();
  });

  it('có .env → trả đường dẫn, nạp biến mới; biến đã có trong môi trường giữ nguyên', () => {
    writeEnv();
    process.env[KEPT] = 'from-process';
    expect(loadEnvFileIfPresent({ NODE_ENV: 'development' }, dir)).toBe(join(dir, '.env'));
    expect(process.env[PROBE]).toBe('from-file');
    expect(process.env[KEPT]).toBe('from-process');
  });

  it('NODE_ENV=test → null dù có .env (lượt test chỉ cấu hình bằng env của tiến trình)', () => {
    writeEnv();
    expect(loadEnvFileIfPresent({ NODE_ENV: 'test' }, dir)).toBeNull();
    expect(process.env[PROBE]).toBeUndefined();
  });

  it('không có NODE_ENV (mặc định development) → vẫn nạp .env nếu có', () => {
    writeEnv();
    expect(loadEnvFileIfPresent({}, dir)).toBe(join(dir, '.env'));
    expect(process.env[PROBE]).toBe('from-file');
  });
});
