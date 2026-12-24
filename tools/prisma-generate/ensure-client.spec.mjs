import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { main } from './ensure-client.mjs';
import { ENGINE_LOCK_MESSAGE } from './run-generate.mjs';
import {
  ENGINE_FILE,
  ENGINE_VERSION,
  GENERATE_MARKER,
  LOCKED_CLI,
  LOCK_LINE,
  SCHEMA,
  VERSION,
  makeFakeLayout,
} from './testing/fake-prisma-layout.mjs';

const CLI = fileURLToPath(new URL('./index.mjs', import.meta.url));
const CLI_ENTRY = 'D:/repo/node_modules/prisma/build/index.js';
const SERVER_DIR = 'D:/repo/apps/server';

function facts(overrides = {}) {
  return {
    sourceSchema: Buffer.from(SCHEMA),
    generatedSchema: Buffer.from(SCHEMA),
    generatedClientVersion: VERSION,
    generatedEngineVersion: ENGINE_VERSION,
    installedClientVersion: VERSION,
    installedCliVersion: VERSION,
    installedEngineVersion: ENGINE_VERSION,
    engines: [{ file: ENGINE_FILE, size: 4096, sourceSize: 4096 }],
    cliEntry: CLI_ENTRY,
    ...overrides,
  };
}

/** Chạy main với dữ kiện và kết quả generate giả; ghi lại log và các lần generate. */
async function run(factOverrides, generateResult = { code: 0, output: '' }) {
  const calls = { out: [], err: [], generate: [] };
  const code = await main({
    serverDir: SERVER_DIR,
    log: (line) => calls.out.push(line),
    logError: (line) => calls.err.push(line),
    collect: () => facts(factOverrides),
    generate: async (options) => {
      calls.generate.push(options);
      return generateResult;
    },
  });
  return { code, ...calls };
}

let layout = null;
afterEach(() => {
  layout?.cleanup();
  layout = null;
});

describe('ensure-client main', () => {
  it('client đã khớp: không chạy prisma generate, in một dòng, mã 0', async () => {
    const result = await run({});
    expect(result.code).toBe(0);
    expect(result.generate).toEqual([]);
    expect(result.out).toEqual([
      'Prisma Client đã khớp prisma/schema.prisma và prisma 6.19.3: bỏ qua prisma generate.',
    ]);
    expect(result.err).toEqual([]);
  });

  it('client cũ: in lý do, chạy prisma generate trong apps/server, mã 0 khi generate xong', async () => {
    const result = await run({ generatedSchema: Buffer.from('cũ') });
    expect(result.code).toBe(0);
    expect(result.generate).toEqual([{ cliEntry: CLI_ENTRY, cwd: SERVER_DIR }]);
    expect(result.out).toEqual(['Chạy prisma generate vì schema.prisma đã đổi từ lần generate trước.']);
    expect(result.err).toEqual([]);
  });

  it('generate lỗi EPERM trên file engine: in hướng dẫn dừng pnpm dev rồi chạy lại, trả mã của Prisma', async () => {
    const result = await run({ generatedSchema: null }, { code: 1, output: `${LOCK_LINE}\n` });
    expect(result.code).toBe(1);
    expect(result.err).toEqual(ENGINE_LOCK_MESSAGE);
  });

  it('generate lỗi khác: báo lỗi chung kèm mã thoát, không nói tới pnpm dev', async () => {
    const result = await run({ generatedSchema: null }, { code: 3, output: 'Error: Schema validation error' });
    expect(result.code).toBe(3);
    expect(result.err).toEqual(['LỖI: prisma generate thất bại (mã thoát 3). Xem lỗi của Prisma phía trên.']);
  });

  it('không chạy được tiến trình prisma: mã 1', async () => {
    const result = await run({ generatedSchema: null }, { code: 1, output: '', error: new Error('ENOENT') });
    expect(result.code).toBe(1);
    expect(result.err).toEqual(['LỖI: không chạy được prisma generate (ENOENT).']);
  });

  it('không tìm thấy prisma CLI: mã 1, gợi ý pnpm install, không generate', async () => {
    const result = await run({ installedCliVersion: null, cliEntry: null });
    expect(result.code).toBe(1);
    expect(result.generate).toEqual([]);
    expect(result.err).toEqual([
      'LỖI: không tìm thấy prisma CLI từ apps/server. Chạy pnpm install rồi chạy lại lệnh này.',
    ]);
  });
});

describe('CLI tools/prisma-generate/index.mjs (repo giả, CLI prisma giả)', () => {
  // Bỏ NODE_PATH (shim của pnpm đặt khi chạy Vitest): nếu không, repo giả vẫn tìm ra Prisma thật của repo.
  const runCli = (serverDir) => {
    const env = { ...process.env };
    delete env.NODE_PATH;
    const result = spawnSync(process.execPath, [CLI, '--server-dir', serverDir], { encoding: 'utf8', env });
    return { code: result.status, out: result.stdout, err: result.stderr };
  };

  it('client đã khớp: mã 0, không gọi CLI prisma', () => {
    layout = makeFakeLayout();
    const { code, out } = runCli(layout.serverDir);
    expect(code).toBe(0);
    expect(out).toContain('bỏ qua prisma generate');
    expect(existsSync(join(layout.serverDir, GENERATE_MARKER))).toBe(false);
  });

  it('schema đổi: gọi `prisma generate` trong apps/server, output của Prisma hiện ra, mã 0', () => {
    layout = makeFakeLayout();
    writeFileSync(join(layout.serverDir, 'prisma', 'schema.prisma'), `${SCHEMA}// đổi\n`);
    const { code, out } = runCli(layout.serverDir);
    expect(code).toBe(0);
    expect(out).toContain('Chạy prisma generate vì schema.prisma đã đổi');
    expect(out).toContain('Generated Prisma Client (fake)');
    expect(readFileSync(join(layout.serverDir, GENERATE_MARKER), 'utf8')).toBe('generate');
  });

  it('phải generate mà file engine bị giữ: lỗi của Prisma vẫn hiện, kèm hướng dẫn dừng pnpm dev, mã 1', () => {
    layout = makeFakeLayout({ cliScript: LOCKED_CLI });
    writeFileSync(join(layout.serverDir, 'prisma', 'schema.prisma'), `${SCHEMA}// đổi\n`);
    const { code, out, err } = runCli(layout.serverDir);
    expect(code).toBe(1);
    expect(out).toContain('Prisma schema loaded from prisma\\schema.prisma');
    expect(err).toContain(LOCK_LINE);
    expect(err).toContain(ENGINE_LOCK_MESSAGE.join('\n'));
  });

  it('chưa pnpm install (không có node_modules): nêu đủ lý do, gợi ý pnpm install, mã 1', () => {
    layout = makeFakeLayout();
    rmSync(join(layout.root, 'node_modules'), { recursive: true, force: true });
    const { code, out, err } = runCli(layout.serverDir);
    expect(code).toBe(1);
    expect(out).toContain(
      'Chạy prisma generate vì không tìm thấy @prisma/client từ apps/server; không tìm thấy prisma CLI từ apps/server; ' +
        'chưa có Prisma Client đã sinh.',
    );
    expect(err).toContain('LỖI: không tìm thấy prisma CLI từ apps/server. Chạy pnpm install rồi chạy lại lệnh này.');
  });
});
