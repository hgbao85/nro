import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SECRET_KEYS } from './secrets.mjs';

const CLI = fileURLToPath(new URL('./index.mjs', import.meta.url));
const FILE_SECRET = 'cli-fixture-file-secret-58b1e0c3a7d2';
const ENV_SECRET = 'cli-fixture-env-secret-0f6a2d94c3e1';
let root = '';

function put(relPath, content) {
  const target = join(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

/** Env của tiến trình con: bỏ các biến secret và NODE_ENV của máy chạy test, thêm `extra`. */
function childEnv(extra = {}) {
  const env = { ...process.env };
  for (const key of [...SECRET_KEYS, 'NODE_ENV']) delete env[key];
  return { ...env, ...extra };
}

function scan(extra = {}) {
  const result = spawnSync(process.execPath, [CLI, '--root', root], { encoding: 'utf8', env: childEnv(extra) });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

function readReport() {
  return readFileSync(join(root, 'test-results', 'bundle-scan.json'), 'utf8');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dw-bundle-cli-'));
  put('apps/client/dist/index.html', '<!doctype html><script type="module" src="/assets/index-a1.js"></script>\n');
  put('apps/client/dist/assets/index-a1.js', 'const v="0.1.0";export{v};\n');
  put('apps/server/.env', `SEED_ADMIN_PASSWORD=${FILE_SECRET}\nSEED_BOT_PASSWORD=\n`);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('bundle-scan CLI', () => {
  it('dist sạch: exit 0, in tên biến và nguồn, ghi báo cáo JSON', () => {
    const { code, out } = scan({ JWT_ACCESS_SECRET: ENV_SECRET });
    expect(code).toBe(0);
    expect(out).toContain('không có phát hiện');
    expect(out).toContain('SEED_ADMIN_PASSWORD: nguồn apps/server/.env');
    expect(out).toContain('JWT_ACCESS_SECRET: nguồn env của tiến trình');
    expect(out).toContain('SEED_BOT_PASSWORD: không nguồn nào đặt giá trị');
    const report = JSON.parse(readReport());
    expect(report).toMatchObject({ ok: true, files: 2, dist: 'apps/client/dist', excluded: ['apps/client/dist/e2e/'] });
    expect(report.findings).toEqual([]);
  });

  it('có phát hiện: exit 1, báo file + tên biến; không bao giờ in hay ghi giá trị secret (NT1-46)', () => {
    put('apps/client/dist/assets/leak-b2.js', `const a="${FILE_SECRET}",b=${JSON.stringify(ENV_SECRET)};\n`);
    put('apps/client/dist/assets/game-c3.js', 'window.__DW_DEBUG__;\n');
    const { code, out, err } = scan({ REFRESH_TOKEN_SECRET: ENV_SECRET });
    expect(code).toBe(1);
    expect(err).toContain(
      'apps/client/dist/assets/leak-b2.js: chứa giá trị của SEED_ADMIN_PASSWORD (nguồn: apps/server/.env)',
    );
    expect(err).toContain('apps/client/dist/assets/leak-b2.js: chứa giá trị của REFRESH_TOKEN_SECRET');
    expect(err).toContain('apps/client/dist/assets/game-c3.js: chứa chuỗi __DW_DEBUG__');
    expect(err).toContain('3 phát hiện');
    const report = readReport();
    expect(JSON.parse(report).ok).toBe(false);
    for (const text of [out, err, report]) {
      expect(text).not.toContain(FILE_SECRET);
      expect(text).not.toContain(ENV_SECRET);
    }
  });

  it('chưa build (thiếu dist/index.html): exit 2', () => {
    rmSync(join(root, 'apps/client/dist'), { recursive: true, force: true });
    const { code, err } = scan();
    expect(code).toBe(2);
    expect(err).toContain('apps/client/dist/index.html');
  });

  it('NODE_ENV=development: cảnh báo bản dev (A-176)', () => {
    put('apps/client/dist/assets/dw-debug-d4.js', 'export{}\n');
    const { code, out, err } = scan({ NODE_ENV: 'development' });
    expect(code).toBe(1);
    expect(`${out}${err}`).toContain('NODE_ENV=development');
    expect(err).toContain('chunk debug');
  });

  it('dist/e2e (bản dev của Playwright) không được quét', () => {
    put('apps/client/dist/e2e/assets/dw-debug-d4.js', 'window.__DW_DEBUG__;\n');
    expect(scan().code).toBe(0);
  });

  it('nguồn client sửa sau bản build: cảnh báo bản build có thể cũ, vẫn quét', () => {
    const builtAt = new Date('2026-01-01T00:00:00Z');
    utimesSync(join(root, 'apps/client/dist/index.html'), builtAt, builtAt);
    put('apps/client/src/main.tsx', 'export {};\n');
    const { code, err } = scan();
    expect(code).toBe(0);
    expect(err).toContain('bản build có thể cũ');
    expect(err).toContain('apps/client/src/main.tsx');
  });
});
