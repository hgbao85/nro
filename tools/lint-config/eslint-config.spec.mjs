// Kiểm eslint.config.js ở gốc repo bằng "file mẫu vi phạm" (P1-02): mỗi ca lint một đoạn code giả ở đúng thư mục
// đích (file không cần tồn tại) và phải bị báo đúng rule. Bắt lỗi flat config: block sau khai báo lại một rule thì
// THAY options của block trước, nên quy tắc chung có thể âm thầm mất ở thư mục con (ARCHITECTURE.md mục 4, 9.6).
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** @type {ESLint} */
let eslint;

/**
 * @param {string} relPath
 * @param {string} code
 * @returns {Promise<string[]>} các ruleId bị báo (lỗi mức error)
 */
async function errorsOf(relPath, code) {
  const [result] = await eslint.lintText(code, { filePath: `${ROOT}/${relPath}` });
  if (result === undefined) throw new Error(`Không có kết quả lint cho ${relPath}`);
  return result.messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? 'fatal');
}

const SERVER_IMPORTS = [
  "import { x } from '@dw/server';",
  "import { Injectable } from '@nestjs/common';",
  "import { x } from '../../../../apps/server/src/main';",
  "import { readFileSync } from 'node:fs';",
  "import { join } from 'path';",
];

const CLIENT_FILES = [
  'apps/client/src/net/probe.ts',
  'apps/client/src/state/probe.ts',
  'apps/client/src/app/probe.tsx',
  'apps/client/src/game/probe.ts',
  'apps/client/src/game/scenes/probe.ts',
  'apps/client/src/features/probe.tsx',
  'apps/client/src/features/hud/probe.ts',
];

// Lần lint đầu nạp config + typescript-eslint (vài giây): làm sẵn ở đây để từng ca không chạm timeout 5 s.
beforeAll(async () => {
  eslint = new ESLint({ cwd: ROOT });
  await errorsOf('apps/server/src/probe.ts', 'export const warmUp = 1;\n');
}, 60_000);

describe('eslint.config.js: client không import server hay API Node ở mọi thư mục con', () => {
  for (const file of CLIENT_FILES) {
    it.each(SERVER_IMPORTS)(`${file}: %s → no-restricted-imports`, async (line) => {
      expect(await errorsOf(file, `${line}\n`)).toContain('no-restricted-imports');
    });
  }

  it('import @dw/shared trong client hợp lệ', async () => {
    expect(await errorsOf('apps/client/src/game/probe.ts', "export { TICK_MS } from '@dw/shared';\n")).toEqual([]);
  });
});

describe('eslint.config.js: quy tắc riêng game/ và features/ vẫn còn', () => {
  it('game/ không import React', async () => {
    expect(await errorsOf('apps/client/src/game/probe.ts', "export { useState } from 'react';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('features/ không import Phaser', async () => {
    expect(await errorsOf('apps/client/src/features/probe.tsx', "export { Scene } from 'phaser';\n")).toContain(
      'no-restricted-imports',
    );
  });
});

describe('eslint.config.js: packages/shared', () => {
  it.each([
    "export { Scene } from 'phaser';",
    "export { Injectable } from '@nestjs/common';",
    "export { readFileSync } from 'node:fs';",
    "export { x } from '@dw/server';",
  ])('%s → no-restricted-imports', async (line) => {
    expect(await errorsOf('packages/shared/src/map/probe.ts', `${line}\n`)).toContain('no-restricted-imports');
  });

  it('không dùng Date', async () => {
    expect(await errorsOf('packages/shared/src/map/probe.ts', 'export const t = Date.now();\n')).toContain(
      'no-restricted-globals',
    );
  });

  it('import zod hợp lệ', async () => {
    expect(await errorsOf('packages/shared/src/map/probe.ts', "export { z } from 'zod';\n")).toEqual([]);
  });
});

describe('eslint.config.js: physics tất định (ARCHITECTURE.md mục 9.6)', () => {
  const PHYSICS_FILE = 'packages/shared/src/physics/probe.ts';

  it.each([
    'export const f = (a: number): number => Math.sin(a);',
    'export const f = (a: number): number => Math.pow(a, 2);',
    'export const f = (): number => Math.random();',
  ])('%s → no-restricted-properties', async (code) => {
    expect(await errorsOf(PHYSICS_FILE, `${code}\n`)).toContain('no-restricted-properties');
  });

  it.each([
    'export const f = (a: number): number => a ** 2;',
    'export function f(a: number): number {\n  let b = a;\n  b **= 2;\n  return b;\n}',
  ])('%s → no-restricted-syntax', async (code) => {
    expect(await errorsOf(PHYSICS_FILE, `${code}\n`)).toContain('no-restricted-syntax');
  });

  it('forwardRef vẫn bị cấm trong physics (selector chung được trải lại)', async () => {
    const code = 'declare function forwardRef(f: () => unknown): unknown;\nexport const r = forwardRef(() => 1);\n';
    expect(await errorsOf(PHYSICS_FILE, code)).toContain('no-restricted-syntax');
  });

  it('nhân/chia thường hợp lệ', async () => {
    expect(await errorsOf(PHYSICS_FILE, 'export const f = (a: number): number => a * a;\n')).toEqual([]);
  });

  it('Date vẫn bị cấm trong physics', async () => {
    expect(await errorsOf(PHYSICS_FILE, 'export const t = Date.now();\n')).toContain('no-restricted-globals');
  });
});

describe('eslint.config.js: quy tắc chung', () => {
  it('server không import code client', async () => {
    expect(await errorsOf('apps/server/src/probe.ts', "export { useState } from 'react';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('không any', async () => {
    expect(await errorsOf('apps/server/src/probe.ts', 'export const a: any = 1;\n')).toContain(
      '@typescript-eslint/no-explicit-any',
    );
  });

  it('file > 400 dòng → dw/max-lines-hard', async () => {
    const code = Array.from({ length: 401 }, (_, i) => `export const v${i} = ${i};`).join('\n');
    expect(await errorsOf('apps/server/src/probe.ts', code)).toContain('dw/max-lines-hard');
  });
});
