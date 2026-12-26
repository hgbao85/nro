#!/usr/bin/env node
// QA – tổng hợp nhiều lượt `pnpm test:perf` (file perf-summary.json lưu sau mỗi lượt) cho NT1-23 (D-01, D-49) và các test
// @sla: mỗi lượt vế nào trượt, bao nhiêu mẫu, các số tham khảo của TEST_PLAN mục 5.6.1 (A-354), CPU, trình dựng WebGL.
//   node qa/tools/perf-summarize.mjs <file1.json> <file2.json> ... [--out perf-x10.json]
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const oi = args.indexOf('--out'); const out = oi >= 0 ? args[oi + 1] : null;
const files = args.filter((a, i) => oi < 0 || (i !== oi && i !== oi + 1));
const runs = files.map((f, i) => {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const m = (name) => j.metrics.find((x) => x.name === name);
  const v = (name) => m(name)?.value ?? null;
  const nt = j.metrics.filter((x) => x.name.startsWith('NT1-23'));
  const failedGates = nt.filter((x) => x.pass === false).map((x) => `${x.name.replace('NT1-23 ', '')}=${x.value}`);
  const sla = j.metrics.filter((x) => !x.name.startsWith('NT1-23') && x.pass !== null && x.pass !== undefined);
  const smooth = j.tests.find((t) => t.test.startsWith('smoothness'));
  const extrasAll = j.data?.find?.((d) => d.name?.includes('extras'))?.data;
  const extrasB = extrasAll?.B;
  const stall = j.data?.find?.((d) => d.name?.includes('trang khựng'))?.data ?? null;
  // D-54 (A-385): bộ đếm đồng hồ vẽ và độ trễ theo đích (công thức cũ) của từng trang; chỉ báo cáo
  const clock = Object.fromEntries(['A', 'B'].map((p) => {
    const rc = extrasAll?.[p]?.renderClock; const td = extrasAll?.[p]?.extras?.targetDelay;
    return [p, rc ? { holds: rc.after.holds, holdMs: Math.round(rc.after.holdMs), brakeMs: Math.round(rc.after.brakeMs), jumpsWindow: rc.after.jumps - rc.before.jumps, jumps: rc.after.jumps, jumpMaxTicks: rc.after.jumpMaxTicks, anchors: rc.after.anchors, targetOutside: td?.outside70_130 ?? null, targetMin: td?.min ?? null } : null];
  }));
  return {
    clock, stallLines: stall?.summaryLines ?? null, stallShared: stall?.sharedRafStalls?.length ?? null,
    run: i + 1, file: f, status: j.status, cpu: j.cpu, renderers: j.webglRenderers,
    nt123: { test: smooth?.status, failedGates,
      a: { over: v('NT1-23 B interpDelayMs.over (ngoài 70–130 ms)'), count: v('NT1-23 B interpDelayMs.count'), p05: v('NT1-23 (a) B trễ nội suy p05'), p50: v('NT1-23 (a) B trễ nội suy p50'), p95: v('NT1-23 (a) B trễ nội suy p95') },
      b: { selfMax: v('NT1-23 (b) A bước của mình lớn nhất'), othersMax: v('NT1-23 (b) B bước người khác lớn nhất') },
      c: { fpsMinA: v('NT1-23 (c) A FPS thấp nhất (cửa sổ 1 s)'), fpsMinB: v('NT1-23 (c) B FPS thấp nhất (cửa sổ 1 s)'), overA: v('NT1-23 A fps.over (cửa sổ < 55)'), overB: v('NT1-23 B fps.over (cửa sổ < 55)') },
      d: { selfMax: v('NT1-23 (d) A lệch của mình lớn nhất'), othersMax: v('NT1-23 (d) B lệch người khác lớn nhất'), othersP95: v('NT1-23 (d) B lệch người khác p95') },
      extras: { starvedA: v('NT1-23 tham khảo: A frame cạn dữ liệu (renderTick vượt snapshot)'), starvedB: v('NT1-23 tham khảo: B frame cạn dữ liệu (renderTick vượt snapshot)'), longestStarvedB: v('NT1-23 tham khảo: B quãng cạn dữ liệu dài nhất'), negativeB: v('NT1-23 tham khảo: B mẫu interpDelayMs âm'), negativeMinB: extrasB?.extras?.negativeDelay?.minMs ?? null, excludedA: v('NT1-23 tham khảo: A frame bị loại A-304 trong cửa sổ'), excludedB: v('NT1-23 tham khảo: B frame bị loại A-304 trong cửa sổ'), airSelfA: v('NT1-23 tham khảo: A lệch lúc nhảy/rơi của mình lớn nhất'), airOthersB: v('NT1-23 tham khảo: B lệch lúc nhảy/rơi người khác lớn nhất') } },
    sla: sla.map((x) => ({ name: x.name, value: x.value, limit: x.limit, pass: x.pass })),
    testsFailed: j.tests.filter((t) => t.status !== 'passed' && t.status !== 'skipped').map((t) => t.test.slice(0, 90)),
  };
});
for (const r of runs) {
  const n = r.nt123;
  console.log(`lượt ${r.run}: ${r.status}; CPU tb ${r.cpu?.meanBusyPercent}% max ${r.cpu?.maxBusyPercent}% ≥90 ${r.cpu?.percentOfSamplesAtOrAbove90}%; NT1-23 ${n.test}${n.failedGates.length ? ' TRƯỢT ' + n.failedGates.join(', ') : ''}; (a) ngoài ${n.a.over}/${n.a.count} p05 ${n.a.p05} p95 ${n.a.p95}; (c) FPS min ${n.c.fpsMinA?.toFixed?.(1)}/${n.c.fpsMinB?.toFixed?.(1)}; (d) ${n.d.selfMax}/${n.d.othersMax?.toFixed?.(1)}; cạn ${n.extras.starvedA}/${n.extras.starvedB}; âm ${n.extras.negativeB} (min ${n.extras.negativeMinB}); loại ${n.extras.excludedA}/${n.extras.excludedB}; nhảy ${n.extras.airSelfA}/${n.extras.airOthersB}; SLA trượt: ${r.sla.filter((x) => !x.pass).map((x) => x.name).join('; ') || 'không'}; test lỗi: ${r.testsFailed.join('; ') || 'không'}`);
  for (const p of ['A', 'B']) { const c = r.clock[p]; if (c) console.log(`   đồng hồ vẽ ${p}: đứng sàn ${c.holds} lần ${c.holdMs} ms, hãm ${c.brakeMs} ms, nhảy ${c.jumpsWindow} trong cửa sổ (${c.jumps} cả lượt, lớn nhất ${c.jumpMaxTicks?.toFixed?.(2)} tick), neo ${c.anchors}; công thức cũ ngoài 70–130: ${c.targetOutside} (min ${c.targetMin?.toFixed?.(1)} ms)`); }
  if (r.stallLines) for (const l of r.stallLines.slice(0, 8)) console.log(`   ${l.slice(0, 400)}`);
}
const ok = runs.filter((r) => r.nt123.test === 'passed').length;
console.log(`\nNT1-23: ${ok}/${runs.length} lượt đạt; @sla: ${runs.filter((r) => r.sla.every((x) => x.pass)).length}/${runs.length} lượt đạt hết`);
if (out) writeFileSync(out, JSON.stringify(runs, null, 2));
