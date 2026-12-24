// Prisma Client đã sinh còn dùng được không (QA-P1-17). `pnpm db:seed` (cả bước seed của `pnpm bootstrap`) chỉ chạy
// `prisma generate` khi client cũ hoặc chưa có: trên Windows, server đang chạy giữ file engine của Prisma nên generate
// lỗi EPERM, trong khi client đã khớp thì generate lại cũng không đổi gì. Client được coi là khớp khi đủ cả bốn điều:
//   1. `schema.prisma` chép trong client đã sinh trùng từng byte với apps/server/prisma/schema.prisma;
//   2. `clientVersion` của client đã sinh bằng phiên bản `@prisma/client` và `prisma` đang cài;
//   3. `engineVersion` của client đã sinh bằng phiên bản engine của `prisma` đang cài (`@prisma/engines-version`);
//   4. mọi file engine mà client đã sinh trỏ tới đều có, khác rỗng và cùng kích thước với bản trong `@prisma/engines`
//      (không có bản gốc để so thì chỉ đòi có và khác rỗng).
// Thiếu dữ liệu hay đọc lỗi ở bất kỳ điều nào thì coi là cũ: generate thừa (như trước QA-P1-17) còn hơn dùng client lệch.
import { join } from 'node:path';
import { fileSize, locatePrisma, readBytes, readText } from './locate.mjs';

const CLIENT_VERSION = /"clientVersion":\s*"([^"]+)"/;
const ENGINE_VERSION = /"engineVersion":\s*"([^"]+)"/;
// Client đã sinh ghi chú thích cho công cụ đóng gói: `path.join(__dirname, "<file>");` cho từng file cần mang theo.
const BUNDLED_FILE = /path\.join\(__dirname,\s*"([^"]+)"\)/g;

/**
 * Đọc phiên bản và danh sách file engine từ `index.js` của client đã sinh.
 * @param {string} indexJs
 * @returns {{ clientVersion: string | null, engineVersion: string | null, engineFiles: string[] }}
 */
export function parseGeneratedIndex(indexJs) {
  const engineFiles = new Set();
  for (const match of indexJs.matchAll(BUNDLED_FILE)) {
    const file = match[1] ?? '';
    if (file !== '' && file !== 'schema.prisma' && !file.includes('/') && !file.includes('\\')) engineFiles.add(file);
  }
  return {
    clientVersion: indexJs.match(CLIENT_VERSION)?.[1] ?? null,
    engineVersion: indexJs.match(ENGINE_VERSION)?.[1] ?? null,
    engineFiles: [...engineFiles].sort(),
  };
}

const stringOrNull = (value) => (typeof value === 'string' ? value : null);

/**
 * @typedef {{
 *   sourceSchema: Buffer | null,
 *   generatedSchema: Buffer | null,
 *   generatedClientVersion: string | null,
 *   generatedEngineVersion: string | null,
 *   installedClientVersion: string | null,
 *   installedCliVersion: string | null,
 *   installedEngineVersion: string | null,
 *   engines: { file: string, size: number | null, sourceSize: number | null }[],
 *   cliEntry: string | null,
 * }} ClientFacts
 */

/**
 * @param {string} serverDir thư mục apps/server
 * @returns {ClientFacts}
 */
export function collectClientFacts(serverDir) {
  const where = locatePrisma(serverDir);
  const generatedDir = where.generatedDir;
  const indexJs = generatedDir === null ? null : readText(join(generatedDir, 'index.js'));
  const parsed = parseGeneratedIndex(indexJs ?? '');
  const enginesVersion = where.enginesVersionPkg?.prisma;
  return {
    sourceSchema: readBytes(where.schemaPath),
    generatedSchema: generatedDir === null ? null : readBytes(join(generatedDir, 'schema.prisma')),
    generatedClientVersion: parsed.clientVersion,
    generatedEngineVersion: parsed.engineVersion,
    installedClientVersion: stringOrNull(where.clientPkg?.version),
    installedCliVersion: stringOrNull(where.cliPkg?.version),
    installedEngineVersion:
      enginesVersion !== null && typeof enginesVersion === 'object'
        ? stringOrNull(enginesVersion.enginesVersion)
        : null,
    engines: parsed.engineFiles.map((file) => ({
      file,
      size: generatedDir === null ? null : fileSize(join(generatedDir, file)),
      sourceSize: where.enginesDir === null ? null : fileSize(join(where.enginesDir, file)),
    })),
    cliEntry: where.cliEntry,
  };
}

/**
 * Có cần chạy `prisma generate` không, kèm lý do (tiếng Việt, để in ra terminal).
 * @param {ClientFacts} facts
 * @returns {{ generate: boolean, reasons: string[] }}
 */
export function decideGenerate(facts) {
  const reasons = [];
  if (facts.installedClientVersion === null) reasons.push('không tìm thấy @prisma/client từ apps/server');
  if (facts.installedCliVersion === null) reasons.push('không tìm thấy prisma CLI từ apps/server');
  if (facts.sourceSchema === null) reasons.push('không đọc được apps/server/prisma/schema.prisma');
  if (facts.generatedSchema === null || facts.generatedClientVersion === null) {
    reasons.push('chưa có Prisma Client đã sinh');
    return { generate: true, reasons };
  }
  if (facts.sourceSchema !== null && !facts.generatedSchema.equals(facts.sourceSchema)) {
    reasons.push('schema.prisma đã đổi từ lần generate trước');
  }
  const installed = facts.installedClientVersion;
  if (installed !== null && facts.generatedClientVersion !== installed) {
    reasons.push(`client đã sinh bằng ${facts.generatedClientVersion}, @prisma/client đang cài ${installed}`);
  }
  if (installed !== null && facts.installedCliVersion !== null && facts.installedCliVersion !== installed) {
    reasons.push(`prisma ${facts.installedCliVersion} khác @prisma/client ${installed}`);
  }
  if (facts.installedEngineVersion === null) reasons.push('không đọc được phiên bản engine của prisma đang cài');
  else if (facts.generatedEngineVersion !== facts.installedEngineVersion) {
    reasons.push('engine của client đã sinh khác phiên bản engine của prisma đang cài');
  }
  if (facts.engines.length === 0) reasons.push('client đã sinh không trỏ tới file engine nào');
  for (const engine of facts.engines) {
    if (engine.size === null || engine.size === 0) reasons.push(`thiếu file engine ${engine.file}`);
    else if (engine.sourceSize !== null && engine.size !== engine.sourceSize) {
      reasons.push(`file engine ${engine.file} khác kích thước bản trong @prisma/engines`);
    }
  }
  return { generate: reasons.length > 0, reasons };
}
