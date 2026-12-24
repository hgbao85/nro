// Tìm Prisma Client đã sinh và các package Prisma đang cài, tính từ apps/server (QA-P1-17).
// Mọi đường dẫn là đường dẫn thật (realpath): với pnpm, `node_modules/@prisma/client` là symlink vào `.pnpm/...`, và
// `@prisma/client` nạp client đã sinh bằng `require('.prisma/client/...')` tính từ vị trí thật đó, nên client đã sinh
// nằm ở `<node_modules chứa @prisma/client>/.prisma/client` (thư mục output mặc định của `prisma generate`).
// Không tìm thấy thì trả `null`, không ném lỗi: bên gọi coi là "chưa có" và chạy `prisma generate`.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * Đường dẫn thật của `<name>/package.json` khi `require` từ thư mục `fromDir`; `null` nếu không tìm thấy.
 * @param {string} fromDir
 * @param {string} name
 * @returns {string | null}
 */
export function resolvePackageJson(fromDir, name) {
  try {
    return realpathSync(createRequire(resolve(fromDir, 'package.json')).resolve(`${name}/package.json`));
  } catch {
    return null;
  }
}

/** @returns {Record<string, unknown> | null} */
export function readJson(path) {
  if (path === null) return null;
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    return value !== null && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/** @returns {string | null} */
export function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

/** @returns {Buffer | null} */
export function readBytes(path) {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

/** Kích thước file (byte); `null` khi không có hoặc không phải file. */
export function fileSize(path) {
  try {
    const info = statSync(path);
    return info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}

/** Đường dẫn file chạy của CLI `prisma` (trường `bin` của package.json), mặc định `build/index.js`. */
function cliEntryOf(prismaPkgPath, cliPkg) {
  const bin = cliPkg.bin;
  const rel = typeof bin === 'string' ? bin : bin !== null && typeof bin === 'object' ? bin.prisma : undefined;
  return join(dirname(prismaPkgPath), typeof rel === 'string' ? rel : 'build/index.js');
}

/**
 * @param {string} serverDir thư mục apps/server
 * @returns {{
 *   schemaPath: string,
 *   generatedDir: string | null,
 *   clientPkg: Record<string, unknown> | null,
 *   cliPkg: Record<string, unknown> | null,
 *   cliEntry: string | null,
 *   enginesDir: string | null,
 *   enginesVersionPkg: Record<string, unknown> | null,
 * }}
 */
export function locatePrisma(serverDir) {
  const prismaClientPkgPath = resolvePackageJson(serverDir, '@prisma/client');
  const prismaPkgPath = resolvePackageJson(serverDir, 'prisma');
  const cliPkg = readJson(prismaPkgPath);
  // Engine do CLI `prisma` tải lúc cài (`@prisma/engines`); phiên bản engine ghi ở `@prisma/engines-version`.
  const enginesPkgPath = prismaPkgPath === null ? null : resolvePackageJson(dirname(prismaPkgPath), '@prisma/engines');
  const enginesVersionPath =
    (enginesPkgPath === null ? null : resolvePackageJson(dirname(enginesPkgPath), '@prisma/engines-version')) ??
    (prismaPkgPath === null ? null : resolvePackageJson(dirname(prismaPkgPath), '@prisma/engines-version'));
  return {
    schemaPath: join(serverDir, 'prisma', 'schema.prisma'),
    generatedDir:
      prismaClientPkgPath === null ? null : resolve(dirname(prismaClientPkgPath), '..', '..', '.prisma', 'client'),
    clientPkg: readJson(prismaClientPkgPath),
    cliPkg,
    cliEntry: prismaPkgPath === null || cliPkg === null ? null : cliEntryOf(prismaPkgPath, cliPkg),
    enginesDir: enginesPkgPath === null ? null : dirname(enginesPkgPath),
    enginesVersionPkg: readJson(enginesVersionPath),
  };
}
