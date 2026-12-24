import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ENGINE_LOCK_MESSAGE, isEngineLockError, runPrismaGenerate } from './run-generate.mjs';
import { LOCKED_CLI, LOCK_LINE } from './testing/fake-prisma-layout.mjs';

const ESC = String.fromCharCode(27);
let dir = '';

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'dw-prisma-run-')));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Bộ ghi giả cho stdout/stderr: giữ lại đúng các byte được chuyển tiếp. */
function sink() {
  const chunks = [];
  return { write: (chunk) => chunks.push(Buffer.from(chunk)), text: () => Buffer.concat(chunks).toString('utf8') };
}

describe('isEngineLockError', () => {
  it('nhận ra lỗi EPERM khi đổi tên file engine (dạng QA-P1-17), cả khi có mã màu ANSI', () => {
    expect(isEngineLockError(`Prisma schema loaded\n${LOCK_LINE}\n`)).toBe(true);
    expect(isEngineLockError(`${ESC}[31mError: EPERM${ESC}[39m: rename 'x/query_engine-windows.dll.node.tmp1'`)).toBe(
      true,
    );
  });

  it('nhận ra EBUSY và file engine của Linux/macOS', () => {
    expect(
      isEngineLockError("EBUSY: resource busy or locked, unlink '/r/libquery_engine-debian-openssl-3.0.x.so.node'"),
    ).toBe(true);
    expect(isEngineLockError("Error: EPERM: rename '/r/libquery_engine-darwin-arm64.dylib.node.tmp9'")).toBe(true);
  });

  it('không nhầm: EPERM ở file khác, hoặc tên engine mà không có mã lỗi', () => {
    expect(isEngineLockError("Error: EPERM: operation not permitted, open 'D:\\repo\\apps\\server\\.env'")).toBe(false);
    expect(isEngineLockError('Downloading query_engine-windows.dll.node\nError: P1001 database unreachable')).toBe(
      false,
    );
    expect(isEngineLockError('')).toBe(false);
  });
});

describe('ENGINE_LOCK_MESSAGE', () => {
  it('nói nguyên nhân (server đang chạy giữ file engine) và cách sửa (dừng pnpm dev, chạy lại)', () => {
    const text = ENGINE_LOCK_MESSAGE.join('\n');
    expect(text).toContain('EPERM/EBUSY');
    expect(text).toContain('server đang chạy (pnpm dev hoặc node dist/main.js) giữ file engine của Prisma');
    expect(text).toContain('dừng pnpm dev (Ctrl+C) rồi chạy lại lệnh vừa chạy (pnpm db:seed hoặc pnpm bootstrap)');
  });
});

describe('runPrismaGenerate', () => {
  it('chạy `<cli> generate` trong thư mục cho trước, chuyển nguyên output ra terminal, trả mã thoát và đuôi output', async () => {
    const cli = join(dir, 'cli.cjs');
    writeFileSync(
      cli,
      "console.log('args=' + process.argv.slice(2).join(' ') + ' cwd=' + process.cwd()); console.error('cảnh báo');",
    );
    const stdout = sink();
    const stderr = sink();
    const result = await runPrismaGenerate({ cliEntry: cli, cwd: dir, stdout, stderr });
    expect(result.code).toBe(0);
    expect(result.error).toBeUndefined();
    expect(stdout.text()).toBe(`args=generate cwd=${dir}\n`);
    expect(stderr.text()).toBe('cảnh báo\n');
    expect(result.output).toContain('args=generate');
    expect(result.output).toContain('cảnh báo');
  });

  it('Prisma lỗi EPERM trên file engine: trả mã thoát của Prisma, output nhận ra được là lỗi khoá', async () => {
    const cli = join(dir, 'cli.cjs');
    writeFileSync(cli, LOCKED_CLI);
    const stderr = sink();
    const result = await runPrismaGenerate({ cliEntry: cli, cwd: dir, stdout: sink(), stderr });
    expect(result.code).toBe(1);
    expect(stderr.text()).toContain(LOCK_LINE);
    expect(isEngineLockError(result.output)).toBe(true);
  });

  it('không tạo được tiến trình con: mã 1 kèm lỗi', async () => {
    const spawnImpl = () => {
      throw new Error('spawn hỏng');
    };
    const result = await runPrismaGenerate({ cliEntry: 'x', cwd: dir, spawnImpl, stdout: sink(), stderr: sink() });
    expect(result).toMatchObject({ code: 1, output: '' });
    expect(result.error?.message).toBe('spawn hỏng');
  });
});
