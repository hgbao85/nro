#!/usr/bin/env node
// QA – Máy quét bản quyền (TC-P1-IP-01, TC-P1-IP-02).
// Cách so khớp đúng theo docs/LEGAL.md mục 2:
//   chuẩn hoá NFD, bỏ dấu (đ -> d), không phân biệt hoa thường,
//   bỏ ký tự ngăn cách (-, _, .) và mọi khoảng trắng (kể cả xuống dòng), rồi tìm chuỗi con.
// Danh sách B (LEGAL.md mục 3): so theo ranh giới từ và tách camelCase, chỉ cho phép trong đường dẫn thư mục repo.
// Danh sách C: cảnh báo riêng của QA, so như danh sách A, cần duyệt tay.
// Bỏ qua đúng một file: docs/LEGAL.md (D-22).
//
// Chạy: node qa/static/copyright-scan.mjs [--repo D:\path] [--out qa/out/<runid>] [--no-history]
// Mã thoát: 0 = sạch (A, B), 1 = có vi phạm A hoặc B, 2 = lỗi chạy.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const repo = resolve(opt('--repo', join(here, '..', '..')));
const runId = opt('--run', 'R' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-'));
const outDir = resolve(opt('--out', join(repo, 'qa', 'out', runId)));
const scanHistory = !args.includes('--no-history');
const EXEMPT = new Set(['docs/LEGAL.md']);

const dec = (b) => Buffer.from(b, 'base64').toString('utf8');
const lists = JSON.parse(readFileSync(join(here, '..', 'data', 'banned-words.json'), 'utf8'));
const listA = lists.listA.map(dec);
const listB = lists.listB.map(dec);
const listC = lists.listC.map(dec);

// ---- chuẩn hoá theo LEGAL.md mục 2 ----
const SEP = /[\s\-_.\u00AD\u200B-\u200D\u2060\uFEFF]/u; // ngăn cách + khoảng trắng + ký tự vô hình
function normChar(ch) {
  if (ch === 'đ' || ch === 'Đ') return 'd';
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
function normWord(w) {
  let s = '';
  for (const ch of w) if (!SEP.test(ch)) s += normChar(ch);
  return s;
}
// Trả về chuỗi đã chuẩn hoá và mảng số dòng tương ứng từng ký tự.
function normText(text) {
  let s = '';
  const lines = [];
  let line = 1;
  for (const ch of text) {
    if (ch === '\n') { line++; continue; }
    if (SEP.test(ch)) continue;
    const n = normChar(ch);
    s += n;
    for (let k = 0; k < n.length; k++) lines.push(line);
  }
  return { s, lines };
}

const uniq = (arr) => [...new Map(arr.map((w) => [normWord(w), w])).entries()];
const A = uniq(listA); // [norm, raw]
const C = uniq(listC).filter(([n]) => !A.some(([a]) => n.includes(a)));

function substringHits(norm, terms) {
  const hits = [];
  for (const [t] of terms) {
    let i = norm.s.indexOf(t);
    while (i >= 0) {
      hits.push({ term: t, lineStart: norm.lines[i], lineEnd: norm.lines[i + t.length - 1] });
      i = norm.s.indexOf(t, i + 1);
    }
  }
  return hits;
}

// Danh sách B: tách token chữ, tách camelCase, so bằng nhau sau khi bỏ dấu.
const B = listB.map((w) => normWord(w));
function wordHits(text) {
  const hits = [];
  const linesArr = text.split('\n');
  linesArr.forEach((ln, idx) => {
    const plain = [...ln].map((ch) => (ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD').replace(/\p{M}/gu, ''))).join('');
    const re = /[A-Za-z]+/g;
    let m;
    while ((m = re.exec(plain))) {
      const parts = m[0].split(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
      let offset = m.index;
      for (const p of parts) {
        if (B.includes(p.toLowerCase())) {
          // Chỉ chấp nhận đúng đường dẫn thư mục repo (LEGAL.md mục 3): "D:\<tên>" hoặc "/d/<tên>",
          // ngay sau tên phải là hết chuỗi hoặc dấu phân cách đường dẫn/khoảng trắng/dấu câu (không phải "-", "_", "." hay chữ số).
          const before = plain.slice(Math.max(0, offset - 4), offset);
          const after = plain.charAt(offset + p.length);
          const allowedPath = (/[A-Za-z]:[\\/]$/.test(before) || /\/[a-z]\/$/.test(before)) && !/[-_.A-Za-z0-9]/.test(after);
          hits.push({ term: p.toLowerCase(), lineStart: idx + 1, lineEnd: idx + 1, allowedPath, col: offset + 1 });
        }
        offset += p.length;
      }
    }
  });
  return hits;
}

function excerpt(text, a, b) {
  const ls = text.split('\n');
  return ls.slice(a - 1, Math.min(b, a + 1)).join(' ⏎ ').trim().slice(0, 200);
}

function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}
function binaryStrings(buf) {
  // Lấy các đoạn ASCII in được dài >= 4 (metadata PNG tEXt, chuỗi trong font...).
  return (buf.toString('latin1').match(/[\x20-\x7e]{4,}/g) || []).join('\n');
}

const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

const result = {
  tool: 'qa/static/copyright-scan.mjs',
  runId,
  repo,
  commit: git('rev-parse', 'HEAD').trim(),
  dirty: git('status', '--porcelain').trim().length > 0,
  exempt: [...EXEMPT],
  rule: 'LEGAL.md muc 2 (A, C: NFD, bo dau, d->d, khong phan biet hoa thuong, bo - _ . va khoang trang, so chuoi con); muc 3 (B: ranh gioi tu + camelCase, cho phep duong dan thu muc repo)',
  filesScanned: 0,
  listA: [],
  listB: [],
  listBAllowed: [],
  listC: [],
  syncWithLegal: null,
};

// 1) Nội dung và tên file (tracked + untracked không bị ignore).
const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(Boolean);
for (const f of files) {
  const rel = f.replace(/\\/g, '/');
  // tên file
  const pn = normText(rel);
  for (const h of substringHits(pn, A)) result.listA.push({ where: 'path', file: rel, term: h.term, excerpt: rel });
  for (const h of substringHits(pn, C)) result.listC.push({ where: 'path', file: rel, term: h.term, excerpt: rel });
  for (const h of wordHits(rel)) (h.allowedPath ? result.listBAllowed : result.listB).push({ where: 'path', file: rel, term: h.term, excerpt: rel });
  if (EXEMPT.has(rel)) continue;
  const full = join(repo, f);
  if (!existsSync(full)) continue;
  const buf = readFileSync(full);
  const text = isBinary(buf) ? binaryStrings(buf) : buf.toString('utf8');
  result.filesScanned++;
  const n = normText(text);
  for (const h of substringHits(n, A)) result.listA.push({ where: 'content', file: rel, line: h.lineStart, lineEnd: h.lineEnd, term: h.term, excerpt: excerpt(text, h.lineStart, h.lineEnd) });
  for (const h of substringHits(n, C)) result.listC.push({ where: 'content', file: rel, line: h.lineStart, lineEnd: h.lineEnd, term: h.term, excerpt: excerpt(text, h.lineStart, h.lineEnd) });
  for (const h of wordHits(text)) (h.allowedPath ? result.listBAllowed : result.listB).push({ where: 'content', file: rel, line: h.lineStart, col: h.col, term: h.term, excerpt: excerpt(text, h.lineStart, h.lineStart) });
}

// 2) Thông điệp commit (chỉ đọc).
if (scanHistory) {
  const log = git('log', '--all', '--format=%H%x1f%B%x1e');
  for (const rec of log.split('\x1e')) {
    const [hash, msg] = rec.split('\x1f');
    if (!msg) continue;
    const h40 = hash.trim();
    const n = normText(msg);
    for (const h of substringHits(n, A)) result.listA.push({ where: 'commit-message', commit: h40, term: h.term, excerpt: excerpt(msg, h.lineStart, h.lineEnd) });
    for (const h of substringHits(n, C)) result.listC.push({ where: 'commit-message', commit: h40, term: h.term, excerpt: excerpt(msg, h.lineStart, h.lineEnd) });
    for (const h of wordHits(msg)) (h.allowedPath ? result.listBAllowed : result.listB).push({ where: 'commit-message', commit: h40, term: h.term, excerpt: excerpt(msg, h.lineStart, h.lineStart) });
  }
}

// 3) Đối chiếu danh sách QA với bảng Danh sách A trong LEGAL.md (đọc file nguồn, không quét nó).
const legalPath = join(repo, 'docs', 'LEGAL.md');
if (existsSync(legalPath)) {
  const legal = readFileSync(legalPath, 'utf8');
  const sec = legal.split(/^## /m).find((s) => s.startsWith('2.')) || '';
  const legalWords = [...sec.matchAll(/`([^`]+)`/g)].map((m) => normWord(m[1]));
  const qaWords = A.map(([n]) => n);
  result.syncWithLegal = {
    missingInQa: [...new Set(legalWords.filter((w) => !qaWords.includes(w)))].length,
    extraInQa: [...new Set(qaWords.filter((w) => !legalWords.includes(w)))].length,
  };
}

// Không in từ cấm ra màn hình/báo cáo: thay bằng chỉ số trong danh sách.
const maskA = new Map(A.map(([n], i) => [n, `A#${i + 1}`]));
const maskC = new Map(C.map(([n], i) => [n, `C#${i + 1}`]));
const mask = (arr, m) => arr.forEach((h) => { h.term = m.get(h.term) || 'B#1'; });
mask(result.listA, maskA);
mask(result.listC, maskC);
mask(result.listB, new Map());
mask(result.listBAllowed, new Map());

mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, 'copyright-scan.json');
writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n');

console.log(`commit ${result.commit}${result.dirty ? ' (có thay đổi chưa commit)' : ''}`);
console.log(`files: ${result.filesScanned}, bỏ qua: ${[...EXEMPT].join(', ')}`);
console.log(`Danh sách A (Blocker): ${result.listA.length}`);
console.log(`Danh sách B (Blocker ngoài đường dẫn repo): ${result.listB.length}  | đường dẫn repo được phép: ${result.listBAllowed.length}`);
console.log(`Danh sách C (cảnh báo, duyệt tay): ${result.listC.length}`);
if (result.syncWithLegal) console.log(`Đồng bộ với LEGAL.md mục 2: thiếu ${result.syncWithLegal.missingInQa}, thừa ${result.syncWithLegal.extraInQa}`);
const show = (title, arr) => {
  if (!arr.length) return;
  console.log(`\n${title}`);
  for (const h of arr) console.log(`  [${h.term}] ${h.file || h.commit?.slice(0, 7)}${h.line ? ':' + h.line : ''} (${h.where})`);
};
show('A:', result.listA);
show('B:', result.listB);
show('C:', result.listC);
console.log(`\nkết quả: ${outFile}`);
process.exit(result.listA.length || result.listB.length ? 1 : 0);
