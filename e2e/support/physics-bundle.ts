// Gói `packages/shared/src/physics/golden-replay.ts` (và mọi file vật lý nó import) thành một script IIFE để chạy trong
// trang của Chromium, Firefox, WebKit (physics-parity.spec.ts, NT1-17, ARCHITECTURE.md mục 9.6 ý 5). Gói lúc chạy test
// bằng esbuild mà Vite của client đang dùng (Vite biến đổi TS và minify bằng chính esbuild này): không thêm dependency,
// không đổi code sản phẩm. esbuild không nằm ở node_modules gốc (pnpm): tìm `vite` từ apps/client (đường dẫn thật trong
// kho pnpm) rồi `require('esbuild')` từ đó; đổi phiên bản Vite/esbuild mà không tìm được thì ném lỗi rõ ràng.
// Hai bản: `source` (không minify, phép tính giữ nguyên như mã nguồn) và `minified` (minify bằng esbuild như bản build
// của Vite). Target = `build.target` mặc định `'modules'` của Vite 6.
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENTRY = path.join(REPO_ROOT, 'packages', 'shared', 'src', 'physics', 'golden-replay.ts');
/** Biến toàn cục của script trong trang: `window.DwPhysicsParity.replayGoldenRun(input)`. */
export const PARITY_GLOBAL = 'DwPhysicsParity';
/** `ESBUILD_MODULES_TARGET` của Vite 6 (giá trị của `build.target: 'modules'`, mặc định khi build client). */
const VITE_MODULES_TARGET = ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'];

export type PhysicsBundleVariant = 'source' | 'minified';
export const PHYSICS_BUNDLE_VARIANTS: readonly PhysicsBundleVariant[] = ['source', 'minified'];

/** Phần tối thiểu của API esbuild mà helper dùng (kiểu đầy đủ chỉ resolve được từ gói vite trong kho pnpm). */
interface EsbuildMessage {
  text: string;
}
interface EsbuildApi {
  version: string;
  build(options: {
    entryPoints: string[];
    bundle: true;
    format: 'iife';
    globalName: string;
    platform: 'browser';
    target: string[];
    minify: boolean;
    write: false;
    logLevel: 'silent';
    legalComments: 'none';
  }): Promise<{ outputFiles?: { text: string }[]; warnings: EsbuildMessage[] }>;
}

export interface PhysicsBundle {
  variant: PhysicsBundleVariant;
  code: string;
  esbuildVersion: string;
  target: readonly string[];
}

function loadEsbuild(): EsbuildApi {
  const fromClient = createRequire(path.join(REPO_ROOT, 'apps', 'client', 'package.json'));
  let vitePackage: string;
  try {
    vitePackage = fromClient.resolve('vite/package.json');
  } catch (err) {
    throw new Error(`physics-bundle: không tìm thấy vite từ apps/client (${String(err)})`);
  }
  try {
    return createRequire(vitePackage)('esbuild') as EsbuildApi;
  } catch (err) {
    throw new Error(`physics-bundle: không nạp được esbuild từ ${vitePackage} (${String(err)})`);
  }
}

const cache = new Map<PhysicsBundleVariant, Promise<PhysicsBundle>>();

async function build(variant: PhysicsBundleVariant): Promise<PhysicsBundle> {
  const esbuild = loadEsbuild();
  const result = await esbuild.build({
    entryPoints: [ENTRY],
    bundle: true,
    format: 'iife',
    globalName: PARITY_GLOBAL,
    platform: 'browser',
    target: VITE_MODULES_TARGET,
    minify: variant === 'minified',
    write: false,
    logLevel: 'silent',
    legalComments: 'none',
  });
  const code = result.outputFiles?.[0]?.text;
  if (code === undefined || code === '') throw new Error(`physics-bundle: esbuild không trả mã (${variant})`);
  if (result.warnings.length > 0) {
    throw new Error(`physics-bundle: esbuild cảnh báo: ${result.warnings.map((w) => w.text).join(' | ')}`);
  }
  return { variant, code, esbuildVersion: esbuild.version, target: VITE_MODULES_TARGET };
}

/** Bản gói `variant`, dựng một lần cho mỗi worker. */
export function physicsBundle(variant: PhysicsBundleVariant): Promise<PhysicsBundle> {
  let pending = cache.get(variant);
  if (pending === undefined) {
    pending = build(variant);
    cache.set(variant, pending);
  }
  return pending;
}

/** Hàm Math không được phép trong code vật lý (A-29, cùng danh sách với rule ESLint của physics). */
const FORBIDDEN_MATH = [
  'random',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
];

/**
 * Thứ bị cấm trong mã đã gói (bỏ comment trước khi tìm): hàm Math siêu việt/ngẫu nhiên, toán tử `**`, đồng hồ
 * (`Date`, `performance`). ESLint chỉ canh mã nguồn; đây là phép kiểm trên đúng mã chạy trong trình duyệt.
 */
export function forbiddenTokensIn(code: string): string[] {
  const body = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found = new Set<string>();
  for (const m of body.matchAll(/\bMath\.([A-Za-z0-9]+)\b/g)) {
    const fn = m[1] ?? '';
    if (FORBIDDEN_MATH.includes(fn)) found.add(`Math.${fn}`);
  }
  if (body.includes('**')) found.add('**');
  for (const m of body.matchAll(/\b(Date|performance)\b/g)) found.add(m[1] ?? '');
  return [...found];
}
