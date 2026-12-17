// Chốt tĩnh của NT1-40 (D-18): danh sách `data-testid` và trường `__DW_DEBUG__` mà E2E kiểm (e2e/support) khớp đúng dòng
// D-18 của docs/DECISIONS.md, và mọi id D-18 có trong mã client (không tính file test).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { D18_DEBUG_FIELDS } from '../../e2e/support/debug-contract.ts';
import { D18_TEST_IDS } from '../../e2e/support/test-ids.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Ô nội dung của dòng D-18 trong bảng quyết định. */
function d18Cell() {
  const text = readFileSync(join(ROOT, 'docs', 'DECISIONS.md'), 'utf8');
  const row = text.split(/\r?\n/).find((line) => line.startsWith('| D-18 |'));
  if (row === undefined) throw new Error('docs/DECISIONS.md: không thấy dòng D-18');
  return row.split(' | ')[1] ?? '';
}

const backticked = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '');

/** `self { eid, predicted {x,y}, … }` → ['self', ['eid', 'predicted', …]]. */
function parseField(token) {
  const top = /^\w+/.exec(token)?.[0] ?? '';
  const open = token.indexOf('{');
  if (open === -1) return [top, []];
  const inner = token.slice(open + 1, token.lastIndexOf('}')).replace(/\{[^{}]*\}/g, '');
  const names = inner
    .split(',')
    .map((part) => /\w+/.exec(part)?.[0] ?? '')
    .filter((name) => name !== '');
  return [top, names];
}

function clientSources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) clientSources(path, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.spec\.tsx?$/.test(entry.name)) out.push(readFileSync(path, 'utf8'));
  }
  return out;
}

describe('D-18 (NT1-40)', () => {
  it('D18_TEST_IDS khớp danh sách data-testid của D-18 ở docs/DECISIONS.md', () => {
    const cell = d18Cell();
    const examples = cell.slice(cell.indexOf('ví dụ'));
    expect(examples.length).toBeLessThan(cell.length);
    expect([...D18_TEST_IDS].sort()).toEqual(backticked(examples).sort());
  });

  it('D18_DEBUG_FIELDS khớp các trường __DW_DEBUG__ của D-18', () => {
    const cell = d18Cell();
    const start = cell.indexOf('gồm:');
    const end = cell.indexOf('Mọi phần tử');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const fields = new Map(backticked(cell.slice(start, end)).map(parseField));
    expect([...fields.keys()]).toEqual([...D18_DEBUG_FIELDS.top]);
    expect(fields.get('map')).toEqual([...D18_DEBUG_FIELDS.map]);
    expect(fields.get('self')).toEqual([...D18_DEBUG_FIELDS.self]);
    expect(fields.get('entities')).toEqual([...D18_DEBUG_FIELDS.entity]);
  });

  it('mọi id D-18 có trong mã client (không tính *.spec.*; id dựng bằng template tính theo tiền tố)', () => {
    const source = clientSources(join(ROOT, 'apps', 'client', 'src')).join('\n');
    const present = (id) => {
      if ([`'${id}'`, `"${id}"`, `\`${id}\``].some((quoted) => source.includes(quoted))) return true;
      const prefix = id.slice(0, id.lastIndexOf('-') + 1);
      return prefix !== '' && source.includes(`\`${prefix}\${`);
    };
    expect(D18_TEST_IDS.filter((id) => !present(id))).toEqual([]);
  });
});
