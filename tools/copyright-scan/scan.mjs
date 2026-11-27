// Quét toàn repo: tên file/thư mục và nội dung file, theo Danh sách A và B của docs/LEGAL.md.
import { readFile } from 'node:fs/promises';
import { decodeFile } from './file-content.mjs';
import { loadLegalTerms } from './legal-terms.mjs';
import { findSegmentHits, findTextHits } from './matchers.mjs';
import { maskTerm } from './normalize.mjs';
import { walkRepo } from './walk.mjs';

/**
 * @typedef {import('./legal-terms.mjs').Term} Term
 * @typedef {{ relPath: string, where: 'line' | 'byte' | 'path', position: number, term: Term }} Hit
 */

/**
 * @param {{ root: string, legalPath: string }} options
 * @returns {Promise<{ hits: Hit[], files: number }>}
 */
export async function scanRepo({ root, legalPath }) {
  const terms = await loadLegalTerms(legalPath);
  /** @type {Hit[]} */
  const hits = [];
  let files = 0;
  for await (const entry of walkRepo(root)) {
    for (const term of findSegmentHits(entry.segment, terms)) {
      hits.push({ relPath: entry.isDir ? `${entry.relPath}/` : entry.relPath, where: 'path', position: 0, term });
    }
    if (entry.isDir) continue;
    files += 1;
    const content = decodeFile(await readFile(entry.absPath), entry.relPath);
    if (content.kind === 'text') {
      for (const hit of findTextHits(content.text, terms)) {
        hits.push({ relPath: entry.relPath, where: 'line', position: hit.line, term: hit.term });
      }
    } else {
      for (const run of content.runs) {
        for (const hit of findTextHits(run.text, terms)) {
          hits.push({ relPath: entry.relPath, where: 'byte', position: run.offset, term: hit.term });
        }
      }
    }
  }
  return { hits, files };
}

/**
 * Một dòng kết quả, dạng `file:dòng: ...`. Từ cấm được che (chỉ giữ chữ đầu, chữ cuối).
 * @param {Hit} hit
 */
export function formatHit(hit) {
  const section = hit.term.list === 'A' ? 2 : 3;
  const label =
    `Danh sách ${hit.term.list} (LEGAL.md mục ${section}), từ thứ ${hit.term.ordinal} ` +
    `"${maskTerm(hit.term.normalized)}"`;
  if (hit.where === 'path') return `${hit.relPath}: tên file/thư mục chứa từ thuộc ${label}`;
  if (hit.where === 'byte') return `${hit.relPath}@byte ${hit.position}: file nhị phân chứa từ thuộc ${label}`;
  return `${hit.relPath}:${hit.position}: ${label}`;
}
