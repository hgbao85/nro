import { lstatSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectClientFacts, decideGenerate, parseGeneratedIndex } from './client-state.mjs';
import { locatePrisma } from './locate.mjs';
import {
  ENGINE_BYTES,
  ENGINE_FILE,
  ENGINE_VERSION,
  SCHEMA,
  VERSION,
  generatedIndex,
  makeFakeLayout,
  makePnpmLayout,
} from './testing/fake-prisma-layout.mjs';

/** Bộ dữ kiện của một client đã khớp; từng test đổi một trường. */
function freshFacts(overrides = {}) {
  return {
    sourceSchema: Buffer.from(SCHEMA),
    generatedSchema: Buffer.from(SCHEMA),
    generatedClientVersion: VERSION,
    generatedEngineVersion: ENGINE_VERSION,
    installedClientVersion: VERSION,
    installedCliVersion: VERSION,
    installedEngineVersion: ENGINE_VERSION,
    engines: [{ file: ENGINE_FILE, size: 4096, sourceSize: 4096 }],
    cliEntry: 'D:/repo/node_modules/prisma/build/index.js',
    ...overrides,
  };
}

let layout = null;
afterEach(() => {
  layout?.cleanup();
  layout = null;
});

describe('parseGeneratedIndex', () => {
  it('đọc clientVersion, engineVersion và file engine (bỏ schema.prisma, bỏ dòng process.cwd)', () => {
    expect(parseGeneratedIndex(generatedIndex())).toEqual({
      clientVersion: VERSION,
      engineVersion: ENGINE_VERSION,
      engineFiles: [ENGINE_FILE],
    });
  });

  it('index.js trống hoặc là bản chờ của @prisma/client (chưa generate): không có phiên bản, không có engine', () => {
    expect(parseGeneratedIndex('')).toEqual({ clientVersion: null, engineVersion: null, engineFiles: [] });
    expect(parseGeneratedIndex("throw new Error('@prisma/client did not initialize yet.')")).toEqual({
      clientVersion: null,
      engineVersion: null,
      engineFiles: [],
    });
  });
});

describe('decideGenerate', () => {
  it('client đã khớp schema, phiên bản và engine: không generate', () => {
    expect(decideGenerate(freshFacts())).toEqual({ generate: false, reasons: [] });
  });

  it('không có bản gốc của engine để so: chỉ đòi file engine có và khác rỗng', () => {
    const engines = [{ file: ENGINE_FILE, size: 10, sourceSize: null }];
    expect(decideGenerate(freshFacts({ engines })).generate).toBe(false);
  });

  it.each([
    ['chưa có client đã sinh', { generatedSchema: null }, 'chưa có Prisma Client đã sinh'],
    ['bản chờ của @prisma/client', { generatedClientVersion: null }, 'chưa có Prisma Client đã sinh'],
    ['schema đổi', { generatedSchema: Buffer.from(`${SCHEMA}// đổi\n`) }, 'schema.prisma đã đổi'],
    ['client sinh bằng bản cũ', { generatedClientVersion: '6.0.0' }, 'client đã sinh bằng 6.0.0'],
    ['CLI lệch @prisma/client', { installedCliVersion: '6.20.0' }, 'prisma 6.20.0 khác @prisma/client 6.19.3'],
    ['engine của bản khác', { generatedEngineVersion: 'abc' }, 'engine của client đã sinh khác phiên bản'],
    ['không đọc được phiên bản engine', { installedEngineVersion: null }, 'không đọc được phiên bản engine'],
    ['không có file engine nào', { engines: [] }, 'không trỏ tới file engine nào'],
    ['thiếu file engine', { engines: [{ file: ENGINE_FILE, size: null, sourceSize: 4096 }] }, 'thiếu file engine'],
    ['file engine rỗng', { engines: [{ file: ENGINE_FILE, size: 0, sourceSize: null }] }, 'thiếu file engine'],
    [
      'file engine chép dở',
      { engines: [{ file: ENGINE_FILE, size: 100, sourceSize: 4096 }] },
      `file engine ${ENGINE_FILE} khác kích thước`,
    ],
    ['thiếu @prisma/client', { installedClientVersion: null }, 'không tìm thấy @prisma/client'],
    ['thiếu prisma CLI', { installedCliVersion: null, cliEntry: null }, 'không tìm thấy prisma CLI'],
    ['không đọc được schema nguồn', { sourceSchema: null }, 'không đọc được apps/server/prisma/schema.prisma'],
  ])('%s: generate', (_label, overrides, reason) => {
    const decision = decideGenerate(freshFacts(overrides));
    expect(decision.generate).toBe(true);
    expect(decision.reasons.join('; ')).toContain(reason);
  });
});

describe('collectClientFacts (repo giả)', () => {
  it('client đã sinh khớp: đọc đúng phiên bản, engine, CLI; không generate', () => {
    layout = makeFakeLayout();
    const facts = collectClientFacts(layout.serverDir);
    expect(facts).toMatchObject({
      generatedClientVersion: VERSION,
      generatedEngineVersion: ENGINE_VERSION,
      installedClientVersion: VERSION,
      installedCliVersion: VERSION,
      installedEngineVersion: ENGINE_VERSION,
      engines: [{ file: ENGINE_FILE, size: ENGINE_BYTES.length, sourceSize: ENGINE_BYTES.length }],
      cliEntry: layout.cliEntry,
    });
    expect(decideGenerate(facts)).toEqual({ generate: false, reasons: [] });
  });

  it('sửa apps/server/prisma/schema.prisma: generate', () => {
    layout = makeFakeLayout();
    writeFileSync(join(layout.serverDir, 'prisma', 'schema.prisma'), `${SCHEMA}model Extra {\n  id Int @id\n}\n`);
    expect(decideGenerate(collectClientFacts(layout.serverDir)).reasons).toEqual([
      'schema.prisma đã đổi từ lần generate trước',
    ]);
  });

  it('file engine của client đã sinh bị xoá hoặc chép dở: generate', () => {
    layout = makeFakeLayout();
    const engine = join(layout.generatedDir, ENGINE_FILE);
    writeFileSync(engine, ENGINE_BYTES.subarray(0, 100));
    expect(decideGenerate(collectClientFacts(layout.serverDir)).reasons).toEqual([
      `file engine ${ENGINE_FILE} khác kích thước bản trong @prisma/engines`,
    ]);
    rmSync(engine);
    expect(decideGenerate(collectClientFacts(layout.serverDir)).reasons).toEqual([`thiếu file engine ${ENGINE_FILE}`]);
  });

  it('chưa có node_modules/.prisma/client (clone sạch): generate', () => {
    layout = makeFakeLayout();
    rmSync(layout.generatedDir, { recursive: true, force: true });
    const decision = decideGenerate(collectClientFacts(layout.serverDir));
    expect(decision).toEqual({ generate: true, reasons: ['chưa có Prisma Client đã sinh'] });
  });

  it('chưa cài package nào (chưa pnpm install): generate, không ném lỗi', () => {
    // Trong tiến trình Vitest, NODE_PATH do shim của pnpm đặt vẫn tìm ra Prisma thật của repo, nên ở đây chỉ kiểm
    // không ném lỗi và phải generate; ca không có package nào chạy ở test CLI (ensure-client.spec.mjs, bỏ NODE_PATH).
    layout = makeFakeLayout();
    rmSync(join(layout.root, 'node_modules'), { recursive: true, force: true });
    expect(decideGenerate(collectClientFacts(layout.serverDir)).generate).toBe(true);
  });
});

describe('collectClientFacts (bố cục pnpm: junction vào node_modules/.pnpm)', () => {
  it('đi theo đường dẫn thật: client đã sinh và engine trong store, CLI trong store; không generate', () => {
    layout = makePnpmLayout();
    expect(lstatSync(join(layout.serverDir, 'node_modules', '@prisma', 'client')).isSymbolicLink()).toBe(true);
    const where = locatePrisma(layout.serverDir);
    expect(where.generatedDir).toBe(layout.generatedDir);
    expect(where.enginesDir).toContain(join('.pnpm', `@prisma+engines@${VERSION}`));
    const facts = collectClientFacts(layout.serverDir);
    expect(facts).toMatchObject({
      generatedClientVersion: VERSION,
      generatedEngineVersion: ENGINE_VERSION,
      installedClientVersion: VERSION,
      installedCliVersion: VERSION,
      installedEngineVersion: ENGINE_VERSION,
      engines: [{ file: ENGINE_FILE, size: ENGINE_BYTES.length, sourceSize: ENGINE_BYTES.length }],
      cliEntry: layout.cliEntry,
    });
    expect(decideGenerate(facts)).toEqual({ generate: false, reasons: [] });
  });

  it('client trong store cũ (schema khác, engine chép dở): generate', () => {
    layout = makePnpmLayout();
    writeFileSync(join(layout.generatedDir, 'schema.prisma'), `${SCHEMA}// bản cũ\n`);
    writeFileSync(join(layout.generatedDir, ENGINE_FILE), ENGINE_BYTES.subarray(0, 100));
    expect(decideGenerate(collectClientFacts(layout.serverDir)).reasons).toEqual([
      'schema.prisma đã đổi từ lần generate trước',
      `file engine ${ENGINE_FILE} khác kích thước bản trong @prisma/engines`,
    ]);
  });
});
