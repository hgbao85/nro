import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatFinding, listDistFiles, scanDist } from './scan.mjs';

const SECRET = 'scan-fixture-secret-4e8d1c27b9a0';
let dist = '';

function put(relPath, content) {
  const target = join(dist, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'dw-bundle-dist-'));
  put('index.html', '<!doctype html><script type="module" src="/assets/index-a1.js"></script>\n');
  put('assets/index-a1.js', 'const v="0.1.0";export{v};\n');
  put('assets/index-a1.css', 'body{margin:0}\n');
});

afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
});

describe('scanDist', () => {
  it('dist sạch → không có phát hiện; đếm file và byte', async () => {
    const result = await scanDist({ dist, secrets: [{ key: 'JWT_ACCESS_SECRET', sources: ['x'], value: SECRET }] });
    expect(result.findings).toEqual([]);
    expect(result.files).toEqual(['assets/index-a1.css', 'assets/index-a1.js', 'index.html']);
    expect(result.bytes).toBeGreaterThan(0);
  });

  it('phát hiện __DW_DEBUG__ trong file JS của dist; bỏ qua dist/e2e', async () => {
    put('assets/game-b2.js', 'Object.defineProperty(window,"__DW_DEBUG__",{get:()=>1});window.__DW_DEBUG__;\n');
    put('e2e/assets/game-c3.js', 'window.__DW_DEBUG__=1;\n');
    put('e2e/assets/dw-debug-d4.js', 'x\n');
    const { findings, files } = await scanDist({ dist });
    expect(findings).toEqual([{ kind: 'debug-global', file: 'assets/game-b2.js', count: 2 }]);
    expect(files.some((f) => f.startsWith('e2e/'))).toBe(false);
  });

  it('chỉ bỏ e2e ở cấp đầu: assets/e2e vẫn quét', async () => {
    put('assets/e2e/x.js', '__DW_DEBUG__\n');
    expect((await scanDist({ dist })).findings).toEqual([{ kind: 'debug-global', file: 'assets/e2e/x.js', count: 1 }]);
  });

  it('chunk tên dw-debug-*.js, file .map và source map nhúng bị báo', async () => {
    put('assets/dw-debug-Dtpbwx7t.js', 'export{}\n');
    put('assets/index-a1.js.map', '{"version":3}\n');
    put('assets/other-e5.js', 'x;\n//# sourceMappingURL=data:application/json;base64,eyJ2IjozfQ==\n');
    const kinds = (await scanDist({ dist })).findings.map((f) => `${f.kind}:${f.file}`).sort();
    expect(kinds).toEqual([
      'debug-chunk:assets/dw-debug-Dtpbwx7t.js',
      'inline-source-map:assets/other-e5.js',
      'source-map:assets/index-a1.js.map',
    ]);
  });

  it('giá trị secret ở dạng nguyên văn, chuỗi JSON thoát ký tự hoặc mã hoá URL đều bị báo, kèm tên biến và nguồn', async () => {
    const tricky = 'q"uote\\slash 7c2e91';
    put('assets/raw-f6.js', `const a="${SECRET}";\n`);
    put('assets/json-g7.js', `const b=${JSON.stringify(tricky)};\n`);
    put('index.html', `<a href="/x?v=${encodeURIComponent(tricky)}">x</a>\n`);
    const secrets = [
      { key: 'JWT_ACCESS_SECRET', sources: ['apps/server/.env'], value: SECRET },
      { key: 'SEED_BOT_PASSWORD', sources: ['env của tiến trình'], value: tricky },
    ];
    const { findings } = await scanDist({ dist, secrets });
    const bot = { kind: 'secret', key: 'SEED_BOT_PASSWORD', sources: ['env của tiến trình'] };
    expect(findings).toEqual([
      { ...bot, file: 'assets/json-g7.js' },
      { kind: 'secret', file: 'assets/raw-f6.js', key: 'JWT_ACCESS_SECRET', sources: ['apps/server/.env'] },
      { ...bot, file: 'index.html' },
    ]);
    for (const finding of findings) {
      const line = formatFinding(finding, 'apps/client/dist');
      expect(line).toContain(finding.key);
      expect(line).not.toContain(SECRET);
      expect(line).not.toContain('7c2e91');
    }
  });
});

describe('listDistFiles', () => {
  it('đường dẫn dùng dấu /, sắp xếp tăng dần', async () => {
    put('assets/sub/z.js', '');
    put('a.txt', '');
    expect(await listDistFiles(dist)).toEqual([
      'a.txt',
      'assets/index-a1.css',
      'assets/index-a1.js',
      'assets/sub/z.js',
      'index.html',
    ]);
  });
});
