import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIST_A_WORD, LIST_B_WORD, capitalize } from './test-terms.mjs';

const CLI = fileURLToPath(new URL('./index.mjs', import.meta.url));
const REAL_LEGAL = fileURLToPath(new URL('../../docs/LEGAL.md', import.meta.url));

let root = '';

function put(relPath, content) {
  const target = join(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function scan(extraArgs = ['--legal', REAL_LEGAL]) {
  const result = spawnSync(process.execPath, [CLI, '--root', root, ...extraArgs], { encoding: 'utf8' });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dw-copyright-'));
  put('src/clean.ts', 'export const greeting = "Xin chào Dragon World";\n');
  put('docs/README.md', '# Tài liệu\n\nRepo nằm ở thư mục gốc của dự án.\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('copyright-scan CLI', () => {
  it('repo sạch: exit 0', () => {
    const { code, out } = scan();
    expect(code).toBe(0);
    expect(out).toContain('không có kết quả');
  });

  it('nội dung chứa từ Danh sách A: exit 1 kèm file:dòng, không in nguyên văn từ cấm', () => {
    put('src/bad.txt', `dòng sạch\nmột ${LIST_A_WORD.toUpperCase()} ở đây\n`);
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('src/bad.txt:2:');
    expect(err.toLowerCase()).not.toContain(LIST_A_WORD);
  });

  it('từ vắt qua hai dòng: báo dòng bắt đầu', () => {
    put('notes/split.md', `a\nb ${LIST_A_WORD.slice(0, 2)}-\n${LIST_A_WORD.slice(2)} c\n`);
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('notes/split.md:2:');
  });

  it('tên file chứa từ cấm: exit 1', () => {
    put(`assets/${capitalize(LIST_A_WORD)}Hero.json`, '{}\n');
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('assets/');
    expect(err).toContain('tên file/thư mục');
  });

  it('Danh sách B: bắt từ đứng riêng, cho phép đường dẫn repo dạng ổ đĩa', () => {
    put('docs/path.md', `Repo ở D:\\${LIST_B_WORD} trên máy dev.\n`);
    expect(scan().code).toBe(0);
    put('src/config.ts', `export const ${LIST_B_WORD}Mode = true;\n`);
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('src/config.ts:1:');
  });

  it('bỏ qua node_modules, dist, coverage, .git, playwright-report, test-results', () => {
    for (const dir of ['node_modules', 'dist', 'coverage', '.git', 'playwright-report', 'test-results']) {
      put(`${dir}/x.txt`, LIST_A_WORD);
      put(`packages/a/${dir}/y.txt`, LIST_A_WORD);
    }
    expect(scan().code).toBe(0);
  });

  it('bỏ qua đúng docs/LEGAL.md, không bỏ qua bản sao ở chỗ khác', () => {
    put('docs/LEGAL.md', '');
    copyFileSync(REAL_LEGAL, join(root, 'docs/LEGAL.md'));
    expect(scan([]).code).toBe(0);
    put('docs/legal-copy.md', '');
    copyFileSync(REAL_LEGAL, join(root, 'docs/legal-copy.md'));
    const { code, err } = scan([]);
    expect(code).toBe(1);
    expect(err).toContain('docs/legal-copy.md:');
    expect(err).not.toMatch(/^docs\/LEGAL\.md:/m);
  });

  it('pnpm-lock.yaml: không quét hash integrity nhưng vẫn quét tên package', () => {
    const hash = `Xx${LIST_A_WORD}+/Yy==`;
    put('pnpm-lock.yaml', `packages:\n  zod@3.25.76:\n    resolution: {integrity: sha512-${hash}}\n`);
    expect(scan().code).toBe(0);
    put('pnpm-lock.yaml', `packages:\n  ${LIST_A_WORD}-utils@1.0.0:\n    resolution: {integrity: sha512-x}\n`);
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('pnpm-lock.yaml:2:');
  });

  it('file nhị phân: quét các đoạn chữ in được', () => {
    put('assets/blob.bin', Buffer.concat([Buffer.from([0, 0, 0]), Buffer.from(`meta ${LIST_A_WORD} end`)]));
    const { code, err } = scan();
    expect(code).toBe(1);
    expect(err).toContain('assets/blob.bin@byte 3');
  });

  it('danh sách từ trong LEGAL.md sai định dạng: exit 2', () => {
    put('fake/LEGAL.md', '# Không có bảng nào\n\n## 2. Danh sách A\n\nTrống.\n');
    const { code, err } = scan(['--legal', join(root, 'fake/LEGAL.md')]);
    expect(code).toBe(2);
    expect(err).toContain('LEGAL.md');
  });
});
