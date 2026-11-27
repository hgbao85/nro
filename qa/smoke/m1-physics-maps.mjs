#!/usr/bin/env node
// QA – kiểm hộp đen vật lý và 2 map GĐ1 trên bản build của @dw/shared (TC-P1-WLD-01..04, NT1-16, NT1-17).
// Không sửa code dự án; chỉ import `packages/shared/dist` của bản checkout được chỉ định.
// Chạy: node qa/smoke/m1-physics-maps.mjs --repo <thư mục checkout đã `pnpm build:shared`>
// Mã thoát: 0 = mọi kiểm tra đạt, 1 = có kiểm tra không đạt.

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const i = args.indexOf('--repo');
const repo = resolve(i >= 0 && args[i + 1] ? args[i + 1] : '.');
const S = await import(pathToFileURL(join(repo, 'packages/shared/dist/index.js')).href);
const { stepPlayer, createPlayerState, CollisionGrid, TileKind, Buttons, TICK_SEC, TILE_SIZE, hashPhysicsState } = S;

const results = [];
const check = (id, name, ok, detail) => results.push({ id, name, ok: Boolean(ok), detail });

function grid(w, h, fill) {
  const tiles = new Array(w * h).fill(TileKind.EMPTY);
  fill((x, y, k) => { tiles[y * w + x] = k; });
  return new CollisionGrid(w, h, tiles);
}
function run(state, g, inputs) {
  let s = state;
  const trace = [s];
  for (const b of inputs) { s = stepPlayer(s, b, g, TICK_SEC); trace.push(s); }
  return trace;
}

// Sàn phẳng tại hàng 38.
const W = 200, H = 40, FLOOR = 38;
const flat = grid(W, H, (set) => { for (let x = 0; x < W; x++) set(x, FLOOR, TileKind.SOLID); });
const floorY = FLOOR * TILE_SIZE;
const start = createPlayerState(320, floorY, 'right', flat);
check('WLD-02', 'spawn đứng trên sàn được nhận là grounded', start.grounded, `y=${start.y}`);

// 1) Đỉnh nhảy: bấm JUMP 1 tick rồi thả.
{
  const t = run(start, flat, [Buttons.JUMP, ...new Array(40).fill(0)]);
  const minY = Math.min(...t.map((s) => s.y));
  const apex = floorY - minY;
  const landed = t[t.length - 1];
  check('WLD-04', 'đỉnh nhảy 107 ± 2 px', Math.abs(apex - 107) <= 2, `apex=${apex.toFixed(2)} px`);
  check('WLD-02', 'tiếp đất đúng mặt sàn sau khi nhảy', landed.grounded && landed.y === floorY, `y=${landed.y}`);
}
// 1b) Giữ JUMP liên tục: không nhảy lại khi chạm đất (chỉ cạnh lên tính), không nhảy đôi trên không.
{
  const t = run(start, flat, new Array(80).fill(Buttons.JUMP));
  const takeoffs = t.slice(1).filter((s, k) => s.vy < 0 && t[k].vy >= 0).length;
  check('WLD-04', 'giữ JUMP 4 s chỉ nhảy 1 lần', takeoffs === 1, `số lần cất cánh=${takeoffs}`);
  const spam = run(start, flat, Array.from({ length: 40 }, (_, k) => (k % 2 === 0 ? Buttons.JUMP : 0)));
  const minY = Math.min(...spam.map((s) => s.y));
  check('AC-10', 'bấm JUMP liên tục khi đang bay không bay cao hơn 1 lần nhảy', floorY - minY <= 109, `độ cao tối đa=${(floorY - minY).toFixed(2)} px`);
}
// 2) Tốc độ chạy và đi bộ trên đất (đo 1 s sau khi ổn định).
for (const [name, buttons, target] of [['chạy', Buttons.RIGHT, 220], ['đi bộ', Buttons.RIGHT | Buttons.WALK, 110]]) {
  const t = run(start, flat, new Array(60).fill(buttons));
  const dx = t[60].x - t[40].x; // 20 bước = 1 s
  check('CTL-01', `tốc độ ${name} ${target} px/s (sai số ≤ 1%)`, Math.abs(dx - target) <= target * 0.01, `đo được ${dx.toFixed(2)} px/s, vx=${t[60].vx}`);
}
// 3) Tường: chạy vào tường rắn ở cột 20.
{
  const g = grid(W, H, (set) => { for (let x = 0; x < W; x++) set(x, FLOOR, TileKind.SOLID); for (let y = 0; y < FLOOR; y++) set(20, y, TileKind.SOLID); });
  const t = run(createPlayerState(320, floorY, 'right', g), g, new Array(100).fill(Buttons.RIGHT));
  const maxX = Math.max(...t.map((s) => s.x));
  const limit = 20 * TILE_SIZE - 10; // nửa hitbox 20 px
  check('WLD-03', 'không xuyên tường khi chạy 5 s', maxX <= limit, `x lớn nhất=${maxX}, giới hạn=${limit}`);
  const edge = run(createPlayerState(60, floorY, 'left', flat), flat, new Array(60).fill(Buttons.LEFT));
  check('WLD-05', 'tường vô hình ở mép trái map', Math.min(...edge.map((s) => s.x)) >= 10, `x nhỏ nhất=${Math.min(...edge.map((s) => s.x))}`);
}
// 4) Rơi tốc độ tối đa (45 px/bước) xuống sàn dày 1 tile, thử 64 độ cao xuất phát khác nhau.
{
  const ROW = 30;
  const g = grid(40, 40, (set) => { for (let x = 0; x < 40; x++) set(x, ROW, TileKind.SOLID); });
  const top = ROW * TILE_SIZE;
  let bad = [];
  for (let y0 = 0; y0 < 64; y0++) {
    const t = run(createPlayerState(320, y0, 'right', g), g, new Array(120).fill(0));
    const end = t[t.length - 1];
    const maxV = Math.max(...t.map((s) => s.vy));
    if (!(end.grounded && end.y === top) || maxV > 900) bad.push(`y0=${y0}: y=${end.y}, vmax=${maxV}`);
  }
  check('WLD-03', 'rơi 900 px/s không xuyên sàn 1 tile (64 độ cao xuất phát)', bad.length === 0, bad.slice(0, 3).join('; ') || 'mọi lần đều đứng đúng mặt sàn');
}
// 5) Platform một chiều: nhảy xuyên từ dưới lên rồi đứng trên.
{
  const g = grid(W, H, (set) => { for (let x = 0; x < W; x++) { set(x, FLOOR, TileKind.SOLID); set(x, FLOOR - 3, TileKind.ONE_WAY); } });
  const t = run(createPlayerState(320, floorY, 'right', g), g, [Buttons.JUMP, ...new Array(40).fill(0)]);
  const end = t[t.length - 1];
  const platTop = (FLOOR - 3) * TILE_SIZE;
  check('WLD-03', 'nhảy xuyên platform một chiều từ dưới lên và đứng trên nó', end.grounded && end.y === platTop, `y cuối=${end.y}, mặt platform=${platTop}`);
}
// 6) Tất định: cùng chuỗi input cho cùng kết quả.
{
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  const inputs = Array.from({ length: 2000 }, () => rnd() % 16);
  const a = run(start, flat, inputs).at(-1);
  const b = run(start, flat, inputs).at(-1);
  check('BLD-06', 'cùng 2000 input cho cùng trạng thái (hash)', hashPhysicsState(0x811c9dc5, a) === hashPhysicsState(0x811c9dc5, b), `hash=${hashPhysicsState(0x811c9dc5, a)}`);
}
// 7) Hai map GĐ1.
{
  const maps = [['dawn_village', 120, 20], ['windy_meadow', 140, 24]];
  const sources = maps.map(([id]) => ({ mapId: id, json: JSON.parse(readFileSync(join(repo, 'packages/shared/content/maps', `${id}.tmj`), 'utf8')) }));
  const { maps: parsed, issues } = S.validateMapSources(sources);
  check('WLD-01', 'validateMapSources: 0 lỗi', issues.length === 0, issues.map((x) => x.message ?? x.code).join('; ') || '0 lỗi');
  for (const [id, w, h] of maps) {
    const m = parsed.get(id);
    check('WLD-01', `${id} ${w}×${h} tile`, m && m.widthTiles === w && m.heightTiles === h && m.tileSize === 32, m ? `${m.widthTiles}×${m.heightTiles}, ${m.widthPx}×${m.heightPx} px` : 'không parse được');
    check('WLD-01', `${id} có spawn "default"`, m && m.spawns.some((s) => s.name === 'default'), m ? m.spawns.map((s) => s.name).join(', ') : '');
    check('WLD-01', `${id} portal trỏ tới map có thật`, m && m.portals.length > 0 && m.portals.every((p) => parsed.has(p.targetMap)), m ? m.portals.map((p) => `${p.targetMap}/${p.targetSpawn}`).join(', ') : '');
  }
  const dv = parsed.get('dawn_village');
  check('WLD-01', 'dawn_village rộng ≥ 3 × 1200 px (D-09)', dv && dv.widthPx >= 3600, dv ? `${dv.widthPx} px` : '');
}

let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? 'ĐẠT ' : 'LỖI '} [${r.id}] ${r.name} — ${r.detail}`); }
console.log(`\n${results.length - failed}/${results.length} đạt`);
process.exit(failed ? 1 : 0);
