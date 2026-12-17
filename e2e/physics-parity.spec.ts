// Golden run vật lý trong trình duyệt (NT1-17, ARCHITECTURE.md mục 9.6 ý 5, AR-27; QA BLD-05, T3), chạy trên cả ba
// trình duyệt: cùng fixture `packages/shared/src/physics/__fixtures__/golden-run.json` với Vitest
// (`player-physics.golden.spec.ts`, Node, mã nguồn TS), phát lại 10.000 bước `stepPlayer` trong trang và đòi trùng
// khít: digest FNV-1a băm trạng thái sau MỌI bước, số lần hồi sinh, 100 checkpoint và trạng thái cuối. Mã chạy trong
// trang là `golden-replay.ts` gói lúc chạy test bằng esbuild của Vite (support/physics-bundle.ts), hai bản: không minify
// và minify như bản build của client. Cùng lượt còn phát lại bằng bản build CJS `packages/shared/dist` mà server chạy
// (webServer của gate build nó trước khi chạy test), để so trình duyệt với đúng mã của server. Không cần server game:
// trang chỉ là tài liệu rỗng.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from '@playwright/test';
import type { GoldenRunFixture, GoldenRunInput, GoldenRunResult } from '../packages/shared/src/physics/golden-replay';
import { attachJson } from './support/machine-load';
import { forbiddenTokensIn, PARITY_GLOBAL, PHYSICS_BUNDLE_VARIANTS, physicsBundle } from './support/physics-bundle';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_FILE = path.join(REPO_ROOT, 'packages', 'shared', 'src', 'physics', '__fixtures__', 'golden-run.json');
const STEPS = 10_000;

const loadBuilt = createRequire(import.meta.url);

/** `replayGoldenRun` của bản build CJS `packages/shared/dist`: server import đúng các file này. */
function serverReplay(replayInput: GoldenRunInput): GoldenRunResult {
  const built = loadBuilt(
    '../packages/shared/dist/physics/golden-replay.js',
  ) as typeof import('../packages/shared/src/physics/golden-replay');
  return built.replayGoldenRun(replayInput);
}

function loadFixture(): GoldenRunFixture {
  const raw: unknown = JSON.parse(readFileSync(FIXTURE_FILE, 'utf8'));
  const f = raw as GoldenRunFixture;
  if (typeof f.inputs !== 'string' || !Array.isArray(f.checkpoints) || typeof f.digest !== 'string') {
    throw new Error(`Fixture golden run hỏng: ${FIXTURE_FILE}`);
  }
  return f;
}

const fixture = loadFixture();
const input: GoldenRunInput = {
  rows: fixture.rows,
  spawnX: fixture.spawnX,
  spawnY: fixture.spawnY,
  inputs: fixture.inputs,
  checkpointEvery: fixture.checkpointEvery,
};
const expected: GoldenRunResult = {
  steps: fixture.steps,
  respawns: fixture.respawns,
  digest: fixture.digest,
  checkpoints: fixture.checkpoints,
  final: fixture.final,
};

/** Checkpoint đầu tiên khác fixture (bước và hai trạng thái), để báo lỗi chỉ đúng chỗ lệch; `null` nếu trùng hết. */
function firstDivergence(actual: GoldenRunResult): string | null {
  const n = Math.max(actual.checkpoints.length, expected.checkpoints.length);
  for (let i = 0; i < n; i += 1) {
    const a = actual.checkpoints[i];
    const e = expected.checkpoints[i];
    if (!isDeepStrictEqual(a, e)) {
      return `lệch từ checkpoint #${i + 1} (bước ${e?.step ?? a?.step}): thực tế ${JSON.stringify(a)}, fixture ${JSON.stringify(e)}`;
    }
  }
  return isDeepStrictEqual(actual.final, expected.final)
    ? null
    : `trạng thái cuối lệch: ${JSON.stringify(actual.final)}`;
}

function expectSameAsFixture(actual: GoldenRunResult, where: string): void {
  const divergence = firstDivergence(actual);
  expect(divergence, `${where}: ${divergence ?? ''}`).toBeNull();
  expect(actual.steps, where).toBe(STEPS);
  expect(actual.digest, `${where}: digest`).toBe(expected.digest);
  expect(actual.respawns, `${where}: số lần hồi sinh`).toBe(expected.respawns);
  expect(actual.checkpoints, `${where}: checkpoint`).toEqual(expected.checkpoints);
  expect(actual.final, `${where}: trạng thái cuối`).toEqual(expected.final);
}

type ParityWindow = Window & Record<string, { replayGoldenRun(i: GoldenRunInput): GoldenRunResult } | undefined>;

test('fixture có 10.000 bước và bản build CJS của server phát lại trùng khít (Node)', () => {
  expect(fixture.inputs).toHaveLength(STEPS);
  expect(fixture.checkpoints).toHaveLength(STEPS / fixture.checkpointEvery);
  expectSameAsFixture(serverReplay(input), 'Node, packages/shared/dist');
});

for (const variant of PHYSICS_BUNDLE_VARIANTS) {
  test(`golden run 10.000 bước trong trình duyệt, bản ${variant}, trùng khít Node (NT1-17)`, async ({
    page,
    browser,
    browserName,
  }, testInfo) => {
    const bundle = await physicsBundle(variant);
    expect(forbiddenTokensIn(bundle.code), 'mã vật lý đã gói chứa phép tính/đồng hồ bị cấm (A-29)').toEqual([]);
    await page.setContent('<!doctype html><title>physics parity</title>');
    await page.addScriptTag({ content: bundle.code });
    const run = await page.evaluate(
      ({ globalName, replayInput }) => {
        const api = (window as unknown as ParityWindow)[globalName];
        if (api === undefined) throw new Error(`thiếu window.${globalName}`);
        const t0 = performance.now();
        const result = api.replayGoldenRun(replayInput);
        return { result, ms: performance.now() - t0 };
      },
      { globalName: PARITY_GLOBAL, replayInput: input },
    );
    await attachJson(testInfo, `physics-parity-${variant}`, {
      browserName,
      browserVersion: browser.version(),
      esbuild: bundle.esbuildVersion,
      target: bundle.target,
      bundleBytes: bundle.code.length,
      steps: run.result.steps,
      respawns: run.result.respawns,
      digest: run.result.digest,
      expectedDigest: expected.digest,
      durationMs: Math.round(run.ms * 10) / 10,
    });
    expectSameAsFixture(run.result, `${browserName} ${browser.version()}, bản ${variant}`);
    // Cùng một lượt: trình duyệt trùng khít bản build mà server chạy (không chỉ trùng file fixture).
    expect(run.result).toEqual(serverReplay(input));
  });
}
