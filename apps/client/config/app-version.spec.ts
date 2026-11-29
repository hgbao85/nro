import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readClientVersion } from './app-version';

describe('readClientVersion', () => {
  it('đọc version x.y.z của apps/client/package.json', () => {
    expect(readClientVersion(fileURLToPath(new URL('../package.json', import.meta.url)))).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('version thiếu hoặc sai dạng → dừng build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dw-client-version-'));
    try {
      for (const body of ['{}', '{"version":"1.0"}', '{"version":"v1.0.0"}', '{"version":1}']) {
        const file = join(dir, 'package.json');
        writeFileSync(file, body);
        expect(() => readClientVersion(file)).toThrow(/x\.y\.z/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
