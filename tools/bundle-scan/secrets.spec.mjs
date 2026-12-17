import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PROCESS_ENV_SOURCE,
  SECRET_KEYS,
  collectSecrets,
  describeSecrets,
  encodedForms,
  readDevDefaults,
} from './secrets.mjs';

let root = '';

function put(relPath, content) {
  const target = join(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  return target;
}

function sources() {
  return {
    envFiles: [
      { path: join(root, '.env'), label: 'apps/server/.env' },
      { path: join(root, '.env.example'), label: 'apps/server/.env.example' },
    ],
    defaultsFile: { path: join(root, 'dev-defaults.ts'), label: 'dev-defaults.ts' },
  };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dw-bundle-secrets-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('collectSecrets', () => {
  it('lấy giá trị JWT_ACCESS_SECRET, REFRESH_TOKEN_SECRET, SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD từ env tiến trình, .env, .env.example và mặc định dev; giá trị rỗng bỏ qua', () => {
    put(
      '.env',
      '\uFEFFJWT_ACCESS_SECRET=  file-access-7d2f9c41b8e3  \nREFRESH_TOKEN_SECRET=""\n' +
        'SEED_ADMIN_PASSWORD="file admin #1" # chú thích\nSEED_BOT_PASSWORD=\nOTHER_KEY=bo-qua-3f8a\n',
    );
    put('.env.example', 'JWT_ACCESS_SECRET=example-access-51ce\nSEED_BOT_PASSWORD=   \n');
    put(
      'dev-defaults.ts',
      "export const DEV_JWT_ACCESS_SECRET = 'default-access-0a9b';\n" +
        "export const DEV_REFRESH_TOKEN_SECRET = 'default-refresh-6e1d';\nexport const DEV_OTHER = 'khong-lay';\n",
    );
    const env = { SEED_BOT_PASSWORD: ' env-bot-2b7c ', REFRESH_TOKEN_SECRET: '', UNRELATED: 'x' };
    const set = collectSecrets({ env, ...sources() });
    const pairs = set.secrets.map((s) => [s.key, s.value, s.sources.join('|')]).sort();
    expect(pairs).toEqual(
      [
        ['JWT_ACCESS_SECRET', 'file-access-7d2f9c41b8e3', 'apps/server/.env'],
        ['JWT_ACCESS_SECRET', 'example-access-51ce', 'apps/server/.env.example'],
        ['JWT_ACCESS_SECRET', 'default-access-0a9b', 'dev-defaults.ts'],
        ['REFRESH_TOKEN_SECRET', 'default-refresh-6e1d', 'dev-defaults.ts'],
        ['SEED_ADMIN_PASSWORD', 'file admin #1', 'apps/server/.env'],
        ['SEED_BOT_PASSWORD', 'env-bot-2b7c', PROCESS_ENV_SOURCE],
      ].sort(),
    );
    expect(set.read).toEqual([PROCESS_ENV_SOURCE, 'apps/server/.env', 'apps/server/.env.example', 'dev-defaults.ts']);
    expect(set.missing).toEqual([]);
  });

  it('cùng biến, cùng giá trị ở nhiều nguồn gộp một mục; file không có ghi vào missing', () => {
    put('.env.example', 'JWT_ACCESS_SECRET=same-value-4c1e\n');
    put('dev-defaults.ts', "export const DEV_JWT_ACCESS_SECRET = 'same-value-4c1e';\n");
    const set = collectSecrets({ env: { JWT_ACCESS_SECRET: 'same-value-4c1e' }, ...sources() });
    expect(set.secrets).toEqual([
      {
        key: 'JWT_ACCESS_SECRET',
        value: 'same-value-4c1e',
        sources: [PROCESS_ENV_SOURCE, 'apps/server/.env.example', 'dev-defaults.ts'],
      },
    ]);
    expect(set.missing).toEqual(['apps/server/.env']);
  });

  it('describeSecrets chỉ có tên biến và nguồn, không có giá trị (NT1-46)', () => {
    put('.env', 'SEED_ADMIN_PASSWORD=khong-duoc-lo-9d3a\n');
    const summary = describeSecrets(collectSecrets({ env: {}, ...sources() }));
    expect(summary.map((s) => s.key)).toEqual(SECRET_KEYS);
    expect(summary.find((s) => s.key === 'SEED_ADMIN_PASSWORD')?.sources).toEqual(['apps/server/.env']);
    expect(JSON.stringify(summary)).not.toContain('khong-duoc-lo-9d3a');
  });
});

describe('readDevDefaults', () => {
  it('đọc đúng hai hằng secret của dev-defaults.ts thật', () => {
    const real = new URL('../../apps/server/src/infra/config/dev-defaults.ts', import.meta.url);
    const defaults = readDevDefaults(real);
    expect(Object.keys(defaults ?? {}).sort()).toEqual(['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_SECRET']);
    for (const value of Object.values(defaults ?? {})) expect(value.length).toBeGreaterThanOrEqual(32);
  });

  it('không có file → null', () => {
    expect(readDevDefaults(join(root, 'khong-co.ts'))).toBeNull();
  });
});

describe('encodedForms', () => {
  it('nguyên văn, JSON, \\uXXXX, nháy đơn, template literal, mã hoá URL; bỏ trùng', () => {
    expect(encodedForms('abc-123')).toEqual(['abc-123']);
    const forms = encodedForms('a"b\\c\'d`e${f}é');
    expect(forms).toContain('a"b\\c\'d`e${f}é');
    expect(forms).toContain('a\\"b\\\\c\'d`e${f}é');
    expect(forms).toContain('a\\"b\\\\c\'d`e${f}\\u00e9');
    expect(forms).toContain('a"b\\\\c\\\'d`e${f}é');
    expect(forms).toContain('a"b\\\\c\'d\\`e\\${f}é');
    expect(forms).toContain(encodeURIComponent('a"b\\c\'d`e${f}é'));
  });
});
