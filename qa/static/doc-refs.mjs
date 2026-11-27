#!/usr/bin/env node
// QA – Kiểm tham chiếu tài liệu (nghiệm thu GĐ0 điểm 3, TC-P1-REG-01).
// 1) Liên kết Markdown tương đối: file tồn tại; anchor (#...) khớp tiêu đề theo kiểu slug GitHub.
// 2) "[X.md](...) mục N.M" / "Phần N" / "§N.M": mục/Phần tồn tại trong file đích (hoặc chính file với §).
// 3) Mã tham chiếu (D-xx, A-xx, AR-xx, Q-xx, P1-xx, NT1-xx, NTC-xx, R1-xx, AS-xxx, G-xx, TC-P1-*):
//    mỗi mã được nhắc phải có chỗ định nghĩa (ô đầu của dòng bảng hoặc mục in đậm) trong file sở hữu.
// Chạy: node qa/static/doc-refs.mjs [--repo D:\path] [--out qa/out/<runid>]

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const repo = resolve(opt('--repo', join(here, '..', '..')));
const outDir = resolve(opt('--out', join(repo, 'qa', 'out', 'doc-refs')));

const files = execFileSync('git', ['-C', repo, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
  .split('\0').filter((f) => f.endsWith('.md'));
const text = Object.fromEntries(files.map((f) => [f, readFileSync(join(repo, f), 'utf8')]));

// ---------- slug kiểu GitHub ----------
function slug(h) {
  return h.trim().toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~]/g, (c) => (c === '_' ? '_' : ''))
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}
const headings = {};
for (const f of files) {
  const seen = new Map();
  const list = [];
  let inCode = false;
  for (const line of text[f].split('\n')) {
    if (/^```/.test(line)) inCode = !inCode;
    if (inCode) continue;
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!m) continue;
    let s = slug(m[2]);
    const n = seen.get(s) || 0;
    seen.set(s, n + 1);
    if (n) s = `${s}-${n}`;
    list.push({ level: m[1].length, title: m[2], slug: s });
  }
  headings[f] = list;
}
const hasSection = (f, num) => (headings[f] || []).some((h) =>
  new RegExp(`^(PHẦN\\s+|Phần\\s+)?${num.replace(/\./g, '\\.')}(\\.|\\s|$)`, 'i').test(h.title.trim()));

const problems = [];
const add = (kind, file, line, detail) => problems.push({ kind, file, line, detail });

// ---------- 1) và 2) liên kết + mục ----------
for (const f of files) {
  const lines = text[f].split('\n');
  let inCode = false;
  lines.forEach((ln, i) => {
    if (/^```/.test(ln)) inCode = !inCode;
    if (inCode) return;
    for (const m of ln.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)(\s+(mục|Phần)\s+(\d+[a-z]?(?:\.\d+[a-z]?)*))?/g)) {
      const href = m[2];
      if (/^(https?:|mailto:|#$)/.test(href)) continue;
      const [p, anchor] = href.split('#');
      const target = p ? relative(repo, resolve(dirname(join(repo, f)), decodeURI(p))).replace(/\\/g, '/') : f;
      if (p && !existsSync(join(repo, target))) { add('link-missing-file', f, i + 1, href); continue; }
      if (anchor && target.endsWith('.md') && !(headings[target] || []).some((h) => h.slug === decodeURIComponent(anchor)))
        add('link-missing-anchor', f, i + 1, href);
      if (m[5] && target.endsWith('.md') && !hasSection(target, m[5]))
        add('section-missing', f, i + 1, `${href} ${m[4]} ${m[5]}`);
    }
    for (const m of ln.matchAll(/§\s?(\d+[a-z]?(?:\.\d+[a-z]?)*)/g)) {
      // § không kèm liên kết: hiểu là mục trong chính file (bỏ qua khi ngay trước có liên kết tới file khác)
      const before = ln.slice(0, m.index);
      const link = /\[[^\]]*\]\(([^)#\s]+\.md)[^)]*\)\s*$/.exec(before);
      const target = link ? relative(repo, resolve(dirname(join(repo, f)), link[1])).replace(/\\/g, '/') : f;
      if (target.endsWith('.md') && existsSync(join(repo, target)) && !hasSection(target, m[1]))
        add('section-missing', f, i + 1, `${link ? link[1] + ' ' : ''}§${m[1]}`);
    }
  });
}

// ---------- 3) mã tham chiếu ----------
const families = [
  { name: 'D', re: /\bD-(\d{2})\b/g, owner: 'docs/DECISIONS.md' },
  { name: 'A', re: /\bA-(\d{2,3})\b/g, owner: 'docs/ASSUMPTIONS.md' },
  { name: 'AR', re: /\bAR-(\d{2})\b/g, owner: 'docs/ARCHITECTURE.md' },
  { name: 'Q', re: /\bQ-(\d{2})\b/g, owner: null },
  { name: 'P1', re: /\bP1-(\d{2})\b/g, owner: 'docs/ROADMAP.md' },
  { name: 'NT1', re: /\bNT1-(\d{2})\b/g, owner: 'docs/ROADMAP.md' },
  { name: 'NTC', re: /\bNTC-(\d{2})\b/g, owner: 'docs/ROADMAP.md' },
  { name: 'R1', re: /\bR1-(\d{2})\b/g, owner: 'docs/ROADMAP.md' },
  { name: 'AS', re: /\bAS-(\d{3})\b/g, owner: 'docs/ASSETS.md' },
  { name: 'G', re: /\bG-(\d{2})\b/g, owner: 'docs/qa/TEST_PLAN.md' },
  { name: 'TC', re: /\bTC-P1-([A-Z]+-\d{2})\b/g, owner: 'docs/qa/TEST_PLAN.md' },
];
const defined = {};
function definitionsIn(f, fam) {
  const out = new Set();
  const src = text[f] || '';
  for (const ln of src.split('\n')) {
    // ô đầu dòng bảng: | D-01 | hoặc | **D-01** |
    const cell = /^\|\s*\**`?([A-Z0-9]+-[A-Z0-9-]+)`?\**\s*\|/.exec(ln);
    if (cell) for (const m of cell[1].matchAll(new RegExp(fam.re.source, 'g'))) out.add(m[0]);
    // mục in đậm đầu dòng: "1. **NTC-01**", "- **A-12**", "**D-35**"
    const bold = /^\s*(?:\d+\.|-|\*)?\s*\*\*([A-Z0-9]+-[A-Z0-9-]+)\*\*/.exec(ln);
    if (bold) for (const m of bold[1].matchAll(new RegExp(fam.re.source, 'g'))) out.add(m[0]);
    // tiêu đề: "### AR-07 ..."
    const h = /^#{1,6}\s+([A-Z0-9]+-[A-Z0-9-]+)/.exec(ln);
    if (h) for (const m of h[1].matchAll(new RegExp(fam.re.source, 'g'))) out.add(m[0]);
  }
  return out;
}
for (const fam of families) {
  if (fam.owner) defined[fam.name] = definitionsIn(fam.owner, fam);
  else {
    defined[fam.name] = new Set();
    for (const f of files) for (const x of definitionsIn(f, fam)) defined[fam.name].add(x);
  }
}
// Mã TC rút gọn trong tài liệu của dev: "QA SET-01..05", "QA AUTH-06, AUTH-08", "TC-P1-AC-05/06"
const tcShort = /\b(SET|BLD|AUTH|CHAR|WLD|MP|CHAT|HUD|CTL|MOB|UI|SEC|AC|NET|PERF|IP|REG)-(\d{2})\b/g;
const refs = {};
for (const f of files) {
  if (f === 'docs/LEGAL.md') continue;
  text[f].split('\n').forEach((ln, i) => {
    for (const fam of families) for (const m of ln.matchAll(fam.re)) {
      (refs[fam.name] ||= []).push({ id: m[0], file: f, line: i + 1 });
    }
    if (f.startsWith('docs/qa/')) return;
    for (const m of ln.matchAll(tcShort)) {
      if (/TC-P1-$/.test(ln.slice(0, m.index))) continue; // đã đếm ở họ TC
      (refs.TC ||= []).push({ id: `TC-P1-${m[0]}`, file: f, line: i + 1, short: true });
    }
  });
}
const undefinedRefs = [];
for (const [fam, list] of Object.entries(refs)) {
  for (const r of list) if (!defined[fam].has(r.id)) undefinedRefs.push({ family: fam, ...r });
}

const result = {
  tool: 'qa/static/doc-refs.mjs',
  commit: execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  files: files.length,
  definedCounts: Object.fromEntries(Object.entries(defined).map(([k, v]) => [k, v.size])),
  problems,
  undefinedRefs,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'doc-refs.json'), JSON.stringify(result, null, 2) + '\n');
console.log(`files ${files.length}; định nghĩa: ${JSON.stringify(result.definedCounts)}`);
console.log(`liên kết/mục lỗi: ${problems.length}; mã không có định nghĩa: ${undefinedRefs.length}`);
for (const p of problems) console.log(`  [${p.kind}] ${p.file}:${p.line} ${p.detail}`);
const grouped = {};
for (const u of undefinedRefs) (grouped[`${u.family} ${u.id}`] ||= []).push(`${u.file}:${u.line}`);
for (const [k, v] of Object.entries(grouped)) console.log(`  [undefined ${k}] ${v.slice(0, 4).join(', ')}${v.length > 4 ? ` (+${v.length - 4})` : ''}`);
process.exit(problems.length || undefinedRefs.length ? 1 : 0);
