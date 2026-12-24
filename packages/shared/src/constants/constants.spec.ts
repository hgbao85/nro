// P1-07: hằng số của @dw/shared phải khớp bảng hằng số trong docs/PROTOCOL.md mục 4 (cả hai chiều: không thiếu,
// không thừa, đúng giá trị, đúng đánh dấu `// env`), hằng auth khớp PROTOCOL.md mục 10, DATABASE.md mục 4.1/11.5
// và mặc định env ở ARCHITECTURE.md mục 15.1. Đổi hằng số mà quên sửa tài liệu (hoặc ngược lại) thì test này đỏ.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as auth from './auth';
import * as game from './game';
import * as net from './net';

const DOCS = fileURLToPath(new URL('../../../../docs/', import.meta.url));
const readDoc = (name: string): string => readFileSync(`${DOCS}${name}`, 'utf8').replace(/\r\n/g, '\n');
const readSource = (name: string): string => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');

type DocValue = number | string | Readonly<Record<string, number>> | { expression: string };
interface DocConst {
  value: DocValue;
  env: boolean;
}

/** Phần văn bản từ dòng tiêu đề `heading` tới tiêu đề cùng cấp kế tiếp. */
function sectionOf(doc: string, heading: string): string {
  const start = doc.indexOf(`\n${heading}`);
  if (start < 0) throw new Error(`Không thấy tiêu đề "${heading}"`);
  const level = /^#+/.exec(heading)?.[0] ?? '##';
  const next = doc.indexOf(`\n${level} `, start + heading.length + 1);
  return doc.slice(start, next < 0 ? undefined : next);
}

function parseValue(raw: string): DocValue {
  const text = raw.trim();
  if (/^-?[\d_]+(\.\d+)?$/.test(text)) return Number(text.replace(/_/g, ''));
  const str = /^'([^']*)'$/.exec(text);
  if (str) return str[1] ?? '';
  const obj = /^\{(.*)\}\s*as const$/.exec(text);
  if (obj) {
    const entries = (obj[1] ?? '')
      .split(',')
      .map((pair) => pair.split(':').map((s) => s.trim()))
      .filter((pair) => pair[0] !== '');
    return Object.fromEntries(entries.map(([k, v]) => [k ?? '', Number(v)]));
  }
  return { expression: text };
}

/** `export const X = ...;` trong khối ```ts của PROTOCOL.md mục 4, nhóm theo file nguồn ghi ở comment `// packages/...`. */
function protocolConstants(): Map<string, Map<string, DocConst>> {
  const section = sectionOf(readDoc('PROTOCOL.md'), '## 4. Hằng số & kiểu cơ bản');
  const block = /```ts\n([\s\S]*?)```/.exec(section)?.[1];
  if (block === undefined) throw new Error('PROTOCOL.md mục 4 không có khối ```ts');
  const byFile = new Map<string, Map<string, DocConst>>();
  let current = new Map<string, DocConst>();
  for (const line of block.split('\n')) {
    const file = /^\/\/ packages\/shared\/src\/(\S+)\.ts/.exec(line);
    if (file) {
      current = new Map();
      byFile.set(file[1] ?? '', current);
      continue;
    }
    const comment = line.indexOf('//');
    const code = comment < 0 ? line : line.slice(0, comment);
    const env = comment >= 0 && /^\/\/\s*env\b/.test(line.slice(comment));
    for (const m of code.matchAll(/export const (\w+) = (.+?);/g)) {
      current.set(m[1] ?? '', { value: parseValue(m[2] ?? ''), env });
    }
  }
  return byFile;
}

/** Tên các hằng có comment bắt đầu bằng `// env` trong file nguồn. */
function envMarkedInSource(source: string): string[] {
  return [...source.matchAll(/^export const (\w+) = [^;]+;\s*\/\/\s*env\b/gm)].map((m) => m[1] ?? '').sort();
}

const DOC = protocolConstants();

describe.each([
  { file: 'constants/game', mod: game as Record<string, unknown>, source: 'game.ts' },
  { file: 'constants/net', mod: net as Record<string, unknown>, source: 'net.ts' },
])('$file khớp PROTOCOL.md mục 4', ({ file, mod, source }) => {
  const doc = DOC.get(file) ?? new Map<string, DocConst>();

  it('cùng một tập tên hằng (không thiếu, không thừa)', () => {
    expect(doc.size).toBeGreaterThan(10);
    expect(Object.keys(mod).sort()).toEqual([...doc.keys()].sort());
  });

  it('đúng giá trị từng hằng', () => {
    for (const [name, { value }] of doc) {
      if (typeof value === 'object' && 'expression' in value) continue; // kiểm riêng bên dưới
      expect({ name, value: mod[name] }).toEqual({ name, value });
    }
  });

  it('đúng tập hằng đánh dấu `// env` (D-17)', () => {
    const docEnv = [...doc].filter(([, c]) => c.env).map(([name]) => name);
    expect(envMarkedInSource(readSource(source))).toEqual(docEnv.sort());
  });
});

describe('bitmask, AnimId, EntityFlags', () => {
  it('BUTTONS_PHASE1_MASK = LEFT | RIGHT | JUMP | WALK = 15', () => {
    const doc = DOC.get('constants/game')?.get('BUTTONS_PHASE1_MASK')?.value;
    expect(doc).toEqual({ expression: 'Buttons.LEFT | Buttons.RIGHT | Buttons.JUMP | Buttons.WALK' });
    expect(game.BUTTONS_PHASE1_MASK).toBe(15);
  });

  it('các bit nút khác nhau, nằm trong BUTTONS_MAX', () => {
    const bits = Object.values(game.Buttons);
    expect(bits.reduce((a, b) => a | b, 0)).toBe(game.BUTTONS_MAX);
    expect(new Set(bits).size).toBe(bits.length);
  });
});

describe('khớp phần văn xuôi của PROTOCOL.md và DATABASE.md', () => {
  const protocol = readDoc('PROTOCOL.md');
  it('nhịp tick: TICK_MS = 1000 / TICK_RATE, TICK_SEC = TICK_MS / 1000, INTERP_DELAY_MS = 2 tick', () => {
    expect(game.TICK_MS).toBe(1000 / game.TICK_RATE);
    expect(game.TICK_SEC).toBe(game.TICK_MS / 1000);
    expect(net.INTERP_DELAY_MS).toBe(2 * game.TICK_MS);
    expect(game.COYOTE_TICKS).toBe(game.COYOTE_TIME_MS / game.TICK_MS);
    expect(game.JUMP_BUFFER_TICKS).toBe(game.JUMP_BUFFER_MS / game.TICK_MS);
  });

  it('RegisterRequestSchema (PROTOCOL.md mục 10.5): username, email, mật khẩu', () => {
    const schema = sectionOf(protocol, '### 10.5 Endpoint');
    const username = /username: z\.string\(\)\.regex\(\/(.+?)\/\)/.exec(schema)?.[1];
    expect(username).toBe(auth.USERNAME_REGEX.source);
    expect(username).toContain(`{${auth.USERNAME_MIN_LEN},${auth.USERNAME_MAX_LEN}}`);
    expect(schema).toContain(`email: z.string().trim().toLowerCase().email().max(${auth.EMAIL_MAX_LEN})`);
    expect(schema).toContain(`password: z.string().min(${auth.PASSWORD_MIN_LEN}).max(${auth.PASSWORD_MAX_LEN})`);
  });

  it('cookie refresh (PROTOCOL.md mục 10.4) và khoá refresh giữa các tab (mục 2)', () => {
    const cookie = sectionOf(protocol, '### 10.4 Cookie refresh `dw_rt` (D-12)');
    expect(cookie).toContain(`### 10.4 Cookie refresh \`${auth.REFRESH_COOKIE_NAME}\``);
    expect(cookie).toContain(`\`Path=${auth.REFRESH_COOKIE_PATH}\``);
    expect(cookie).toContain(`\`${auth.REFRESH_TOKEN_VERSION}.{sid}.{gen}.{nonce}.{mac}\``);
    expect(protocol).toContain(`navigator.locks.request('${auth.AUTH_REFRESH_LOCK_NAME}'`);
  });

  it('DATABASE.md: username 4–20 ký tự (mục 4.1), tên nhân vật {3,16} (mục 11.5), độ dài cột', () => {
    const database = readDoc('DATABASE.md');
    expect(sectionOf(database, '### 4.1 Tài khoản & phiên (GĐ1)')).toContain(
      `regex chỉ nhận ${auth.USERNAME_MIN_LEN}–${auth.USERNAME_MAX_LEN} ký tự \`[a-z0-9_]\``,
    );
    const names = sectionOf(database, '### 11.5 Tên nhân vật, tên cấm & xoá mềm (D-15, D-42)');
    expect(names).toContain(`{${auth.CHARACTER_NAME_MIN_LEN},${auth.CHARACTER_NAME_MAX_LEN}}$/u`);
    expect(database).toContain(`username           String        @db.VarChar(${auth.USERNAME_MAX_LEN})`);
    expect(database).toContain(`email              String        @unique @db.VarChar(${auth.EMAIL_MAX_LEN})`);
  });
});

describe('mặc định env ở ARCHITECTURE.md mục 15.1 bằng hằng của @dw/shared', () => {
  const table = sectionOf(readDoc('ARCHITECTURE.md'), '### 15.1 Biến môi trường server');
  const defaults = new Map<string, string>();
  for (const row of table.split('\n')) {
    const cells = row.split('|').map((c) => c.trim());
    const names = [...(cells[1] ?? '').matchAll(/`(\w+)`/g)].map((m) => m[1] ?? '');
    const values = (cells[3] ?? '').split(' / ').map((v) => v.replace(/`/g, '').trim());
    names.forEach((name, i) => defaults.set(name, values[i] ?? ''));
  }
  const envConstants = [...DOC.values()].flatMap((consts) => [...consts].filter(([, c]) => c.env).map(([n]) => n));
  const authEnv = envMarkedInSource(readSource('auth.ts'));
  const all: Record<string, unknown> = { ...game, ...net, ...auth };

  it.each([...envConstants, ...authEnv])('%s', (name) => {
    expect(defaults.get(name)).toBe(String(all[name]));
  });
});

describe('hằng rate limit, đồng bộ đồng hồ của M3 (PROTOCOL.md mục 5.6, 7.3, 7.4, 9)', () => {
  it('bucket map:ready 2 / nạp 2/s, time:ping 3 / nạp 1/s; client dồn đúng TIME_PING_BURST ping', () => {
    expect(net.MAP_READY_BURST).toBe(2);
    expect(net.MAP_READY_PER_SEC).toBe(2);
    expect(net.TIME_PING_BURST).toBe(3);
    expect(net.TIME_PING_PER_SEC).toBe(1);
    expect(net.MAP_READY_BURST).toBeGreaterThanOrEqual(1);
    expect(net.TIME_PING_BURST).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(net.MAP_READY_BURST) && Number.isInteger(net.TIME_PING_BURST)).toBe(true);
  });

  it('ping dồn đầu kết nối xong trước chu kỳ ping thường', () => {
    expect(net.PING_BURST_GAP_MS).toBe(300);
    expect((net.TIME_PING_BURST - 1) * net.PING_BURST_GAP_MS).toBeLessThan(net.PING_INTERVAL_MS);
  });

  it('mẫu đồng hồ: trung vị 5 mẫu ≤ CLOCK_SYNC_SAMPLES, rtt tối đa 10 s, neo lại +2/−4 tick', () => {
    expect(net.PING_MEDIAN_SAMPLES).toBe(5);
    expect(net.PING_MEDIAN_SAMPLES).toBeLessThanOrEqual(net.CLOCK_SYNC_SAMPLES);
    expect(net.CLOCK_SAMPLE_MAX_RTT_MS).toBe(10_000);
    expect(net.RENDER_TICK_MAX_AHEAD).toBe(2);
    expect(net.RENDER_TICK_MAX_BEHIND).toBe(4);
  });
});

describe('lịch tự nối lại (D-55, PROTOCOL.md mục 1.4)', () => {
  const SLOTS = net.RECONNECT_GRACE_SLOTS_MS;
  const JITTER = net.RECONNECT_SLOT_JITTER_MS;
  const FIRST = SLOTS[0] ?? Number.NaN;
  const LAST = SLOTS.at(-1) ?? Number.NaN;

  it('RECONNECT_GRACE_SLOTS_MS ở PROTOCOL.md mục 4 khớp giá trị (biểu thức mảng, kiểm riêng)', () => {
    const doc = DOC.get('constants/net')?.get('RECONNECT_GRACE_SLOTS_MS')?.value;
    expect(doc).toEqual({ expression: '[1_000, 3_000, 5_500, 8_000] as const' });
    expect(SLOTS).toEqual([1_000, 3_000, 5_500, 8_000]);
  });

  it('mốc tăng dần, cách nhau hơn biên lệch; mốc cuối cộng lệch vẫn trước khi hết grace', () => {
    SLOTS.forEach((slot, n) => {
      const prev = SLOTS[n - 1];
      if (prev !== undefined) expect(slot - prev).toBeGreaterThan(JITTER);
    });
    expect(FIRST).toBeGreaterThan(0);
    expect(LAST + JITTER).toBeLessThan(net.RECONNECT_GRACE_MS);
  });

  it('lần thử treo tới hết hạn mở engine: lần 3 bắt đầu muộn nhất ở mốc đầu + lệch + 2 × hạn mở < grace', () => {
    expect(net.RECONNECT_OPEN_TIMEOUT_MS).toBeGreaterThan(0);
    expect(FIRST + JITTER + 2 * net.RECONNECT_OPEN_TIMEOUT_MS).toBeLessThan(net.RECONNECT_GRACE_MS);
  });

  it('sau các mốc 12–15 s; cửa sổ 60 s từ mốc đầu ≤ 8 lần, cộng kết nối trước khi rớt vẫn < 10/phút (D-28)', () => {
    expect(net.RECONNECT_DELAY_MAX_MS * (1 + net.RECONNECT_RANDOMIZATION_FACTOR)).toBe(15_000);
    // Lần đầu sau mốc ≥ mốc cuối + RECONNECT_DELAY_MAX_MS, các lần sau cách nhau ≥ chừng đó; cửa sổ nửa mở.
    const afterSlots = Math.ceil((FIRST + 60_000 - LAST) / net.RECONNECT_DELAY_MAX_MS) - 1;
    expect(SLOTS.length + afterSlots).toBeLessThanOrEqual(8);
    expect(SLOTS.length + afterSlots + 1).toBeLessThan(10);
  });
});

describe('đồng hồ vẽ RenderClock (D-54, PROTOCOL.md mục 7.4)', () => {
  const ms = (ticks: number): number => ticks * game.TICK_MS;
  const FLOOR = net.RENDER_CLOCK_FLOOR_TICKS;
  const CEIL = net.RENDER_CLOCK_CEIL_TICKS;

  it('dải [sàn, trần] giữ mẫu D-49 trong [75, 125] ms; cặp snapshot dồn đo đúng 75 và 125, không nhảy', () => {
    expect(ms(1 + FLOOR)).toBeGreaterThanOrEqual(75);
    expect(ms(CEIL)).toBeLessThanOrEqual(125);
    expect(CEIL - FLOOR).toBeGreaterThanOrEqual(2);
  });

  it('hãm: sàn < điểm hãm < 1 tick; quãng nghẽn đi (1 − sàn) tick ∈ [20, 30] ms', () => {
    expect(FLOOR).toBeLessThan(net.RENDER_CLOCK_BRAKE_TICKS);
    expect(net.RENDER_CLOCK_BRAKE_TICKS).toBeLessThan(1);
    expect(ms(1 - FLOOR)).toBeGreaterThanOrEqual(20);
    expect(ms(1 - FLOOR)).toBeLessThanOrEqual(30);
    expect(net.RENDER_CLOCK_BRAKE_RATE).toBeGreaterThan(0);
    expect(net.RENDER_CLOCK_BRAKE_RATE).toBeLessThan(1);
  });

  it('tốc độ bám đích: chậm < 1 < nhanh; bước rơi tối đa mỗi frame 60 Hz khi bắt kịp ≤ TILE_SIZE − 5', () => {
    expect(net.RENDER_CLOCK_SLOWDOWN_RATE).toBeGreaterThan(0);
    expect(net.RENDER_CLOCK_SLOWDOWN_RATE).toBeLessThan(1);
    expect(net.RENDER_CLOCK_CATCHUP_RATE).toBeGreaterThan(1);
    expect((net.RENDER_CLOCK_CATCHUP_RATE * game.MAX_FALL_SPEED) / 60).toBeLessThanOrEqual(game.TILE_SIZE - 5);
  });

  it('neo lần đầu: khoảng [tick − (trần − lề), tick − 1 − sàn] không rỗng, nằm trong dải sàn–trần', () => {
    const low = CEIL - net.RENDER_CLOCK_ANCHOR_MARGIN_TICKS;
    expect(net.RENDER_CLOCK_ANCHOR_MARGIN_TICKS).toBeGreaterThan(0);
    expect(low).toBeGreaterThanOrEqual(1 + FLOOR);
    expect(low).toBeLessThanOrEqual(CEIL);
  });
});
