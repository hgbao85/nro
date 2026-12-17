import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newerSources } from './freshness.mjs';

const BUILT_AT = new Date('2026-01-01T00:00:00Z');
const OLDER = new Date('2025-12-31T00:00:00Z');
const NEWER = new Date('2026-01-02T00:00:00Z');
let root = '';

function put(relPath, at) {
  const target = join(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, 'x\n');
  utimesSync(target, at, at);
  return target;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dw-bundle-fresh-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('newerSources', () => {
  it('liệt kê file nguồn của client và @dw/shared sửa sau dist/index.html; bỏ *.spec.* và node_modules', async () => {
    const built = put('apps/client/dist/index.html', BUILT_AT);
    put('apps/client/src/app/old.ts', OLDER);
    put('apps/client/src/app/new.tsx', NEWER);
    put('apps/client/src/app/new.spec.tsx', NEWER);
    put('apps/client/index.html', NEWER);
    put('packages/shared/src/physics/step.ts', NEWER);
    put('packages/shared/content/maps/a.tmj', OLDER);
    put('packages/shared/src/node_modules/x/index.js', NEWER);
    expect(await newerSources(root, built)).toEqual([
      'apps/client/index.html',
      'apps/client/src/app/new.tsx',
      'packages/shared/src/physics/step.ts',
    ]);
  });

  it('không có bản build hoặc thư mục nguồn → không cảnh báo', async () => {
    expect(await newerSources(root, join(root, 'apps/client/dist/index.html'))).toEqual([]);
    const built = put('apps/client/dist/index.html', BUILT_AT);
    expect(await newerSources(root, built)).toEqual([]);
  });
});
