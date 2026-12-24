// Repo giả cho test của tools/prisma-generate: apps/server với schema, node_modules có @prisma/client, prisma (CLI giả),
// @prisma/engines, @prisma/engines-version và một client đã sinh khớp schema. `makeFakeLayout`: node_modules phẳng
// kiểu npm; `makePnpmLayout`: bố cục của pnpm (package thật nằm trong `node_modules/.pnpm/<bản>/node_modules`,
// apps/server và các package chỉ có liên kết thư mục tới đó, client đã sinh nằm cạnh bản thật của @prisma/client).
// Chỉ dùng trong *.spec.mjs.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const VERSION = '6.19.3';
export const ENGINE_VERSION = 'e0e1e2e3e4e5e6e7e8e9eaebecedeeeff0f1f2f3';
export const ENGINE_FILE = 'query_engine-windows.dll.node';
export const ENGINE_BYTES = Buffer.alloc(4096, 7);
export const SCHEMA = 'generator client {\n  provider = "prisma-client-js"\n}\n\nmodel Account {\n  id Int @id\n}\n';
export const GENERATE_MARKER = 'fake-generate-ran.txt';

/** CLI giả mặc định: ghi file đánh dấu vào thư mục làm việc (apps/server), in một dòng rồi thoát 0. */
export const OK_CLI = [
  "const { writeFileSync } = require('node:fs');",
  `writeFileSync(${JSON.stringify(GENERATE_MARKER)}, process.argv.slice(2).join(' '));`,
  "console.log('Generated Prisma Client (fake)');",
  '',
].join('\n');

/** Dòng lỗi Prisma in ra khi server đang chạy giữ file engine (dạng QA ghi ở QA-P1-17). */
export const LOCK_LINE =
  `Error: EPERM: operation not permitted, rename 'D:\\repo\\node_modules\\.prisma\\client\\${ENGINE_FILE}.tmp4242' ` +
  `-> 'D:\\repo\\node_modules\\.prisma\\client\\${ENGINE_FILE}'`;

/** CLI giả mô phỏng lỗi đó: in schema đã nạp ra stdout, dòng lỗi ra stderr, thoát 1. */
export const LOCKED_CLI = [
  `console.log(${JSON.stringify('Prisma schema loaded from prisma\\schema.prisma')});`,
  `console.error(${JSON.stringify(LOCK_LINE)});`,
  'process.exitCode = 1;',
  '',
].join('\n');

/** `index.js` tối giản theo đúng các dòng mà client-state.mjs đọc từ client do Prisma 6 sinh. */
export function generatedIndex({
  clientVersion = VERSION,
  engineVersion = ENGINE_VERSION,
  engineFile = ENGINE_FILE,
} = {}) {
  return [
    'const config = {',
    `  "clientVersion": "${clientVersion}",`,
    `  "engineVersion": "${engineVersion}",`,
    '}',
    '// file annotations for bundling tools to include these files',
    `path.join(__dirname, "${engineFile}");`,
    `path.join(process.cwd(), "../../node_modules/.prisma/client/${engineFile}")`,
    'path.join(__dirname, "schema.prisma");',
    '',
  ].join('\n');
}

/**
 * @param {{ cliScript?: string }} [options]
 */
export function makeFakeLayout({ cliScript = OK_CLI } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dw-prisma-gen-')));
  const put = (rel, content) => {
    const target = join(root, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const json = (value) => JSON.stringify(value);
  put('apps/server/package.json', json({ name: 'fake-server', private: true }));
  put('apps/server/prisma/schema.prisma', SCHEMA);
  put('node_modules/@prisma/client/package.json', json({ name: '@prisma/client', version: VERSION }));
  put(
    'node_modules/prisma/package.json',
    json({ name: 'prisma', version: VERSION, bin: { prisma: 'build/index.js' } }),
  );
  put('node_modules/prisma/build/index.js', cliScript);
  put('node_modules/@prisma/engines/package.json', json({ name: '@prisma/engines', version: VERSION }));
  put(`node_modules/@prisma/engines/${ENGINE_FILE}`, ENGINE_BYTES);
  put(
    'node_modules/@prisma/engines-version/package.json',
    json({
      name: '@prisma/engines-version',
      version: `0.0.0-${ENGINE_VERSION}`,
      prisma: { enginesVersion: ENGINE_VERSION },
    }),
  );
  put('node_modules/.prisma/client/schema.prisma', SCHEMA);
  put('node_modules/.prisma/client/index.js', generatedIndex());
  put(`node_modules/.prisma/client/${ENGINE_FILE}`, ENGINE_BYTES);
  return {
    root,
    serverDir: join(root, 'apps', 'server'),
    generatedDir: join(root, 'node_modules', '.prisma', 'client'),
    cliEntry: join(root, 'node_modules', 'prisma', 'build', 'index.js'),
    put,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

/** Tên thư mục bản trong store của pnpm (dạng `<tên>@<bản>`, như pnpm 9 đặt). */
export const PNPM_CLIENT_DIR = `@prisma+client@${VERSION}_prisma@${VERSION}`;
const PNPM_CLI_DIR = `prisma@${VERSION}`;
const PNPM_ENGINES_DIR = `@prisma+engines@${VERSION}`;

/**
 * Bố cục của pnpm: `apps/server/node_modules/@prisma/client` và `apps/server/node_modules/prisma` là junction (Windows,
 * không cần quyền quản trị; nơi khác là symlink thư mục) vào `node_modules/.pnpm/...`; `@prisma/engines` là junction
 * cạnh bản thật của `prisma`; `@prisma/engines-version` nằm cạnh bản thật của `@prisma/engines`; client đã sinh ở
 * `node_modules/.pnpm/<bản của @prisma/client>/node_modules/.prisma/client`. Không có `node_modules/@prisma` hay
 * `node_modules/.prisma` phẳng ở gốc, nên test chỉ đúng khi công cụ đi theo đường dẫn thật vào store.
 * @param {{ cliScript?: string }} [options]
 */
export function makePnpmLayout({ cliScript = OK_CLI } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dw-prisma-pnpm-')));
  const put = (rel, content) => {
    const target = join(root, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const link = (rel, targetRel) => {
    const path = join(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(join(root, targetRel), path, 'junction');
  };
  const json = (value) => JSON.stringify(value);
  const store = (dir, rel) => `node_modules/.pnpm/${dir}/node_modules/${rel}`;
  put('apps/server/package.json', json({ name: 'fake-server', private: true }));
  put('apps/server/prisma/schema.prisma', SCHEMA);
  put(store(PNPM_CLIENT_DIR, '@prisma/client/package.json'), json({ name: '@prisma/client', version: VERSION }));
  put(store(PNPM_CLIENT_DIR, '.prisma/client/schema.prisma'), SCHEMA);
  put(store(PNPM_CLIENT_DIR, '.prisma/client/index.js'), generatedIndex());
  put(store(PNPM_CLIENT_DIR, `.prisma/client/${ENGINE_FILE}`), ENGINE_BYTES);
  put(
    store(PNPM_CLI_DIR, 'prisma/package.json'),
    json({ name: 'prisma', version: VERSION, bin: { prisma: 'build/index.js' } }),
  );
  put(store(PNPM_CLI_DIR, 'prisma/build/index.js'), cliScript);
  put(store(PNPM_ENGINES_DIR, '@prisma/engines/package.json'), json({ name: '@prisma/engines', version: VERSION }));
  put(store(PNPM_ENGINES_DIR, `@prisma/engines/${ENGINE_FILE}`), ENGINE_BYTES);
  put(
    store(PNPM_ENGINES_DIR, '@prisma/engines-version/package.json'),
    json({
      name: '@prisma/engines-version',
      version: `0.0.0-${ENGINE_VERSION}`,
      prisma: { enginesVersion: ENGINE_VERSION },
    }),
  );
  link('apps/server/node_modules/@prisma/client', store(PNPM_CLIENT_DIR, '@prisma/client'));
  link('apps/server/node_modules/prisma', store(PNPM_CLI_DIR, 'prisma'));
  link(store(PNPM_CLI_DIR, '@prisma/engines'), store(PNPM_ENGINES_DIR, '@prisma/engines'));
  return {
    root,
    serverDir: join(root, 'apps', 'server'),
    generatedDir: join(root, 'node_modules', '.pnpm', PNPM_CLIENT_DIR, 'node_modules', '.prisma', 'client'),
    cliEntry: join(root, 'node_modules', '.pnpm', PNPM_CLI_DIR, 'node_modules', 'prisma', 'build', 'index.js'),
    put,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
