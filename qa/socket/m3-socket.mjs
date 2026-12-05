#!/usr/bin/env node
// QA – hộp đen Socket.IO /game cho smoke M3 (viết từ PROTOCOL.md mục 2–8, D-08, D-28, D-29, D-35, D-36, D-38).
// Chạy từ thư mục checkout (đã `pnpm build:shared`):
//   node qa/socket/m3-socket.mjs --cases handshake,schema,preready,portal,respawn,stats,tick,budget,bucket
//     [--base http://127.0.0.1:13000] [--origin http://localhost:15173] [--env apps/server/.env] [--pg dwqa-postgres-1]
//   --cases prepare --player-file m3-player.json  rồi  --cases maintenance --player-file m3-player.json (MAINTENANCE_MODE=true)
//   --cases sd        ghi nhận phần tạm lệch sang M4 (SD-1 mất kết nối, SD-2 chat:send) + NT1-51 vị trí sau khi đứt
//   --cases respawn2  WLD-17, server MAP_INSTANCE_CAPACITY=1, MAX_INSTANCES_PER_MAP=2
// Server cho pha thường: RL_* nới cao, DEV_TOOLS=true, NODE_ENV=development. Pha budget/bucket: ngưỡng vi phạm mặc định.
// Nhịp gửi dùng paced() (bù theo lịch): trên Windows setInterval(33 ms) của Node chỉ chạy khoảng 21 lần/giây.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { api, sleep, uid } from '../lib/http.mjs';
import { connect, decodeJwt, signJwt } from '../lib/sio-raw.mjs';
import { loadMap, loadShared, planToFall, planToPortal } from '../lib/route.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('--base', 'http://127.0.0.1:13000');
const ORIGIN = opt('--origin', 'http://localhost:15173');
const PG = opt('--pg', 'dwqa-postgres-1');
const ENVF = opt('--env', 'apps/server/.env');
const CASES = opt('--cases', 'handshake,schema,preready,portal,respawn,stats,tick').split(',');
const A = api(BASE, { origin: ORIGIN });
const S = await loadShared('.');
const envVal = (k) => (readFileSync(ENVF, 'utf8').match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();
const sql = (q) => execFileSync('docker', ['exec', PG, 'psql', '-U', 'dw', '-d', 'dragonworld', '-Atc', q], { encoding: 'utf8' }).trim();
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail: String(detail).slice(0, 300) }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${name}${detail ? ' — ' + String(detail).slice(0, 220) : ''}`); };
const codeOf = (e) => e?.data?.code ?? e?.code ?? null;
const errCodes = (s) => s.events.filter((e) => e.name === 'error').map((e) => `${e.data?.code}@${(e.t / 1000).toFixed(1)}s`);

const PW = 'Qa-pass-' + uid() + uid();
const termsVersion = (await A.get('/api/public/terms')).json?.version;
async function player() {
  const u = { username: `qa_m3_${uid()}`, email: `qa-m3-${uid()}@dw.test`, password: PW };
  const r = await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion });
  const token = r.json?.accessToken;
  const c = await A.post('/api/characters', { name: 'QA' + uid(), race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
  const ch = c.json?.character ?? c.json;
  if (!token || !ch?.id) throw new Error(`tạo người chơi lỗi: ${r.status}/${c.status}`);
  return { ...u, token, characterId: ch.id, accountId: decodeJwt(token).sub };
}
const auth = (p, o = {}) => ({ token: p.token, characterId: p.characterId, protocolVersion: S.PROTOCOL_VERSION, clientVersion: '0.1.0', ...o });
async function enterGame(p, { sendReady = true } = {}) {
  const s = connect(BASE, { auth: auth(p), origin: ORIGIN });
  const r = await s.ready();
  if (r?.error) return { s, error: r.error };
  const welcome = await s.wait('session:welcome', 5000);
  const enter = await s.wait('map:enter', 5000);
  let ack = null;
  if (sendReady && enter) ack = await s.emitAck('map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
  return { s, welcome, enter, ack };
}
const selfOf = (snap) => (Array.isArray(snap) ? { tick: snap[0], ack: snap[1], x: snap[2]?.[0], y: snap[2]?.[1] } : null);
const lastSelf = (s) => { const e = [...s.events].reverse().find((x) => x.name === 'world:snapshot'); return e ? selfOf(e.data) : null; };
/** Gửi `perSec` gói/s theo lịch t0 + i/perSec (bù gói trễ, không phụ thuộc độ phân giải timer). Trả hàm dừng → số gói đã gửi. */
function paced(perSec, send) {
  const t0 = performance.now(); let n = 0;
  const iv = setInterval(() => { const due = Math.floor(((performance.now() - t0) * perSec) / 1000); while (n < due) { send(); n++; } }, 5);
  return () => { clearInterval(iv); return { n, rate: n / ((performance.now() - t0) / 1000) }; };
}
/** Gửi chuỗi buttons đều 20 input/s theo mốc t0 + i·50 ms (không cộng dồn trễ của setTimeout). Trả seq cuối. */
async function sendPlan(s, inputs, seq0 = 0) {
  const t0 = performance.now(); let seq = seq0;
  for (let i = 0; i < inputs.length; i++) {
    const wait = t0 + i * 50 - performance.now();
    if (wait > 0) await sleep(wait);
    s.emit('move:input', [++seq, inputs[i]]);
  }
  return seq;
}

const cases = {
  async handshake() {
    const p = await player(); const q = await player();
    const secret = envVal('JWT_ACCESS_SECRET');
    const claims = decodeJwt(p.token);
    const now = Math.floor(Date.now() / 1000);
    const variants = [
      ['không có auth (thiếu protocolVersion, bước 1)', undefined, 'PROTOCOL_MISMATCH'],
      ['token rỗng', auth(p, { token: '' }), 'AUTH_INVALID'],
      ['sai chữ ký', auth(p, { token: p.token.slice(0, -4) + 'abcd' }), 'AUTH_INVALID'],
      ['alg none', auth(p, { token: await signJwt(claims, '', { alg: 'none', typ: 'JWT' }) }), 'AUTH_INVALID'],
      ['ký bằng secret khác', auth(p, { token: await signJwt(claims, 'not-the-secret-0123456789abcdef0123') }), 'AUTH_INVALID'],
      ['hết hạn', auth(p, { token: secret ? await signJwt({ ...claims, iat: now - 1000, exp: now - 100 }, secret) : 'x' }), 'AUTH_EXPIRED'],
      ['protocolVersion 2', auth(p, { protocolVersion: 2 }), 'PROTOCOL_MISMATCH'],
      ['clientVersion 0.0.1', auth(p, { clientVersion: '0.0.1' }), 'PROTOCOL_MISMATCH'],
      ['characterId không phải UUID', auth(p, { characterId: 'abc' }), 'CHARACTER_NOT_FOUND'],
      ['characterId của tài khoản khác', auth(p, { characterId: q.characterId }), 'CHARACTER_NOT_FOUND'],
    ];
    for (const [n, a, exp] of variants) {
      const s = connect(BASE, { auth: a, origin: ORIGIN });
      const r = await s.ready();
      await sleep(300);
      const got = r?.error?.data?.code ?? r?.error?.code ?? (s.connected ? 'CONNECTED' : 'NONE');
      check('MP-01', `handshake ${n} → connect_error ${exp}, không nhận event game`, got === exp && s.count('session:welcome') === 0 && s.count('map:enter') === 0, `nhận ${got}${n === 'hết hạn' && !secret ? ' (thiếu JWT_ACCESS_SECRET để ký)' : ''}`);
      s.close();
    }
    // xoá mềm rồi kết nối
    const del = await A.del(`/api/characters/${q.characterId}`, { confirmName: (await A.get('/api/characters', { token: q.token })).json?.characters?.[0]?.name }, { token: q.token });
    const s2 = connect(BASE, { auth: auth(q), origin: ORIGIN }); const r2 = await s2.ready();
    check('MP-01', 'handshake nhân vật đã xoá mềm → CHARACTER_NOT_FOUND', del.status === 204 && codeOf(r2?.error) === 'CHARACTER_NOT_FOUND', `${del.status} ${codeOf(r2?.error)}`); s2.close();
    // sid đã thu hồi (đăng xuất)
    const l = await A.post('/api/auth/login', { login: p.username, password: PW, rememberMe: false });
    await A.post('/api/auth/logout', undefined, { cookie: l.cookie, token: l.json?.accessToken });
    const s3 = connect(BASE, { auth: auth(p, { token: l.json?.accessToken }), origin: ORIGIN }); const r3 = await s3.ready();
    check('MP-01', 'handshake token của sid đã đăng xuất → AUTH_INVALID', codeOf(r3?.error) === 'AUTH_INVALID', codeOf(r3?.error)); s3.close();
    // vào được bình thường
    const g = await enterGame(p);
    check('MP-19', 'kết nối hợp lệ: session:welcome rồi map:enter, map:ready ack ok', g.welcome && g.enter && g.ack?.ok === true && g.welcome.tickRate === 20 && g.welcome.protocolVersion === S.PROTOCOL_VERSION, `welcome=${JSON.stringify(g.welcome ?? g.error).slice(0, 120)} enter=${g.enter?.mapId}/${g.enter?.reason} ack=${JSON.stringify(g.ack)}`);
    const firstSnap = await g.s.wait('world:snapshot', 3000);
    check('MP-18', 'sau ack có world:snapshot [tick, ackSeq, self, entities]', Array.isArray(firstSnap) && firstSnap.length === 4, JSON.stringify(firstSnap).slice(0, 120));
    g.s.close();
  },

  async schema() {
    const p = await player(); const { s } = await enterGame(p);
    await sleep(300);
    s.emit('move:input', [1, 2, 999]); s.emit('move:input', [2, 'x']); s.emit('move:input', { seq: 3 });
    await sleep(600);
    check('AC-01/02', 'move:input sai schema → error INVALID_PAYLOAD', errCodes(s).some((c) => c.startsWith('INVALID_PAYLOAD')), errCodes(s).join(','));
    s.emit('teleport', { x: 3000, y: 100 }); await sleep(600);
    check('AC-03', 'event lạ → error UNKNOWN_EVENT', errCodes(s).some((c) => c.startsWith('UNKNOWN_EVENT')), errCodes(s).join(','));
    s.emit('move:input', [5, 0]); await sleep(200); s.emit('move:input', [5, 0]); s.emit('move:input', [4, 0]); await sleep(1200);
    check('AC-07', 'seq trùng/cũ → error SEQ_INVALID', errCodes(s).some((c) => c.startsWith('SEQ_INVALID')), errCodes(s).join(','));
    s.raw('42/game,' + JSON.stringify(['move:input', [6, 0, 'x'.repeat(1100)]]));
    await sleep(1500);
    check('AC-04', 'message > 1024 byte → transport bị đóng', Boolean(s.closed), JSON.stringify(s.closed));
  },

  async preready() {
    const p = await player();
    const { s, enter } = await enterGame(p, { sendReady: false });
    for (let i = 1; i <= 10; i++) s.emit('move:input', [i, S.Buttons.RIGHT]);
    const chat = await s.emitAck('chat:send', { channel: 'map', text: 'qa' }, 2000);
    await sleep(800);
    check('AC-13', 'move:input trước map:ready bị bỏ lặng lẽ (không error)', !s.events.some((e) => e.name === 'error' && e.data?.event === 'move:input'), errCodes(s).join(',') || 'không error');
    check('CHAT-11', 'chat:send trước map:ready → ack NOT_IN_GAME (nếu M3 đã có chat)', chat?.code === 'NOT_IN_GAME' || chat?.timeout, JSON.stringify(chat));
    const ack = await s.emitAck('map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
    s.emit('move:input', [1, 0]); await sleep(600);
    const snap = lastSelf(s);
    check('AC-13', 'sau map:ready, input seq 1 được nhận (lastAcceptedSeq chưa bị đổi)', ack?.ok === true && snap?.ack >= 1 && !errCodes(s).some((c) => c.startsWith('SEQ_INVALID')), `ack=${JSON.stringify(ack)} ackSeq=${snap?.ack}`);
    const mm = await s.emitAck('map:ready', { mapId: 'windy_meadow', instanceId: 'windy_meadow:9' });
    check('AC-12', 'map:ready sai map/instance → ack MAP_MISMATCH', mm?.code === 'MAP_MISMATCH', JSON.stringify(mm));
    s.close();
  },

  async portal() {
    const p = await player(); const g = await enterGame(p);
    const plan = planToPortal(S, loadMap(S, '.', g.enter.mapId));
    check('WLD-08', `lập đường tới portal ${plan.portal?.name ?? ''}`, !plan.fell && !plan.timeout, `${plan.inputs.length} bước`);
    const t0 = Date.now();
    const enter2 = g.s.wait('map:enter', plan.inputs.length * 50 + 8000, (d) => d.reason === 'portal');
    await sendPlan(g.s, plan.inputs);
    const e = await enter2;
    check('WLD-08/09', 'tới portal → map:enter reason portal sang windy_meadow', e?.mapId === 'windy_meadow' && e?.spawn, `${JSON.stringify(e).slice(0, 160)} sau ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const despawnSelf = g.s.events.some((x) => x.name === 'error');
    if (e) {
      const ack = await g.s.emitAck('map:ready', { mapId: e.mapId, instanceId: e.instanceId });
      await sleep(2500);
      const db = sql(`select map_id from characters where id='${p.characterId}'`);
      check('WLD-09', 'map:ready ack ok; DB characters.map_id = windy_meadow', ack?.ok === true && db === 'windy_meadow', `ack=${JSON.stringify(ack)} db=${db}`);
      // quay lại ngay: trong PORTAL_COOLDOWN_MS chạm portal không có tác dụng (spawn from_dawn_village cách portal; chỉ ghi nhận)
    }
    check('AC-13', 'không có error trong lúc đi tới portal', !despawnSelf, errCodes(g.s).join(','));
    g.s.close();
  },

  async respawn() { // D-38: rơi khỏi đáy → map:enter respawn về spawn default, giữ map và khu. windy_meadow có hố ở cột tile 114–116
    const p = await player(); const g = await enterGame(p);
    const toPortal = planToPortal(S, loadMap(S, '.', g.enter.mapId));
    const e1p = g.s.wait('map:enter', toPortal.inputs.length * 50 + 8000, (d) => d.reason === 'portal');
    let seq = await sendPlan(g.s, toPortal.inputs);
    const e1 = await e1p;
    if (!e1) { check('WLD-05', 'không tới được windy_meadow để thử rơi', false, errCodes(g.s).join(',')); g.s.close(); return; }
    await g.s.emitAck('map:ready', { mapId: e1.mapId, instanceId: e1.instanceId });
    await sleep(500);
    const wm = loadMap(S, '.', 'windy_meadow');
    const fall = planToFall(S, wm, 'from_dawn_village', true);
    check('WLD-05', 'lập đường từ from_dawn_village tới hố của windy_meadow', fall.fell, `${fall.inputs.length} bước, x cuối ${fall.final.x.toFixed(0)}`);
    const e2p = g.s.wait('map:enter', fall.inputs.length * 50 + 8000, (d) => d.reason === 'respawn');
    seq = await sendPlan(g.s, fall.inputs, seq);
    const e2 = await e2p;
    const def = wm.map.spawns.find((x) => x.name === 'default');
    check('WLD-05', 'rơi khỏi đáy → map:enter respawn, cùng mapId + instanceId, toạ độ spawn default', e2?.mapId === 'windy_meadow' && e2?.instanceId === e1.instanceId && Math.abs((e2?.spawn?.x ?? -1e9) - def.x) <= 1 && Math.abs((e2?.spawn?.y ?? -1e9) - def.y) <= 1, `${JSON.stringify(e2).slice(0, 200)}; default=(${def.x},${def.y}); khu trước ${e1.instanceId}`);
    if (e2) {
      const ack = await g.s.emitAck('map:ready', { mapId: e2.mapId, instanceId: e2.instanceId });
      g.s.emit('move:input', [++seq, 0]); await sleep(800);
      const me = lastSelf(g.s);
      check('WLD-05', 'sau respawn: ack ok, snapshot ở spawn default', ack?.ok === true && Math.abs(me?.x - def.x) <= 2, `ack=${JSON.stringify(ack)} self=(${me?.x},${me?.y})`);
    }
    g.s.close();
  },

  // WLD-17 (TEST_PLAN 0.4, A-214): server pha I với MAP_INSTANCE_CAPACITY=1, MAX_INSTANCES_PER_MAP=2.
  // A qua cổng trước → windy_meadow:1; B sau → windy_meadow:2; B rơi hố → respawn vẫn windy_meadow:2, A không thấy B.
  async respawn2() {
    const wm = loadMap(S, '.', 'windy_meadow');
    const cross = async (label) => {
      const p = await player(); const g = await enterGame(p);
      const plan = planToPortal(S, loadMap(S, '.', g.enter.mapId));
      const ep = g.s.wait('map:enter', plan.inputs.length * 50 + 8000, (d) => d.reason === 'portal');
      const seq = await sendPlan(g.s, plan.inputs);
      const e = await ep;
      if (e) await g.s.emitAck('map:ready', { mapId: e.mapId, instanceId: e.instanceId });
      console.log(`  ${label}: vào ${g.enter.instanceId} → qua cổng ${e?.instanceId}`);
      return { p, g, e, seq };
    };
    const A1 = await cross('A'); const B1 = await cross('B');
    check('WLD-17', 'MAP_INSTANCE_CAPACITY=1: A ở windy_meadow:1, B ở windy_meadow:2', A1.e?.instanceId === 'windy_meadow:1' && B1.e?.instanceId === 'windy_meadow:2', `A=${A1.e?.instanceId} B=${B1.e?.instanceId}`);
    await sleep(500);
    const fall = planToFall(S, wm, 'from_dawn_village', true);
    const rp = B1.g.s.wait('map:enter', fall.inputs.length * 50 + 8000, (d) => d.reason === 'respawn');
    await sendPlan(B1.g.s, fall.inputs, B1.seq);
    const r = await rp;
    const seenByA = A1.g.s.events.filter((x) => x.name === 'entity:spawn').length;
    check('WLD-17', 'B rơi hố → map:enter respawn, instanceId vẫn windy_meadow:2 (D-38); A (khu 1) không nhận entity:spawn của B', r?.reason === 'respawn' && r?.instanceId === 'windy_meadow:2' && seenByA === 0, `${JSON.stringify(r).slice(0, 160)}; entity:spawn ở A: ${seenByA}`);
    A1.g.s.close(); B1.g.s.close();
  },

  async stats() {
    const p = await player(); const g = await enterGame(p);
    const st = await g.s.wait('player:stats', 3000);
    const db = sql(`select hp||','||ki||','||level||','||exp||','||gold from characters where id='${p.characterId}'`);
    check('HUD-01', 'player:stats khớp dòng characters (hp, ki, level, exp, gold; số lớn dạng chuỗi)', st && `${st.hp},${st.ki},${st.level},${st.exp},${st.gold}` === db && typeof st.exp === 'string' && typeof st.gold === 'string', `stats=${JSON.stringify(st)} db=${db}`);
    const t0 = performance.now();
    const next = g.s.wait('player:stats', 3000, (d) => d.hp === 123);
    const r = await A.post(`/api/dev/characters/${p.characterId}/stats`, { hp: 123 }, { token: p.token });
    const got = await next; const ms = performance.now() - t0;
    const db2 = sql(`select hp from characters where id='${p.characterId}'`);
    const audit = sql(`select count(*) from audit_logs where action='dev.stats.set' and character_id='${p.characterId}'`);
    check('HUD-02', 'dev tool hp=123 → 200, player:stats mới ≤ 500 ms, DB đổi, audit dev.stats.set', r.status === 200 && got && ms <= 500 && db2 === '123' && Number(audit) >= 1, `${r.status} ${code(r)} ${ms.toFixed(0)} ms db=${db2} audit=${audit}`);
    const exp = await A.post(`/api/dev/characters/${p.characterId}/stats`, { exp: '300' }, { token: p.token });
    const lv = await g.s.wait('player:stats', 2000, (d) => d.exp === '300');
    check('HUD-03', 'exp 300 → level 3, expToNext 600 (bảng EXP tạm D-37)', exp.status === 200 && lv?.level === 3 && lv?.expToNext === '600', JSON.stringify(lv));
    g.s.close();
  },

  async tick() {
    const p = await player(); const g = await enterGame(p);
    const ticks = []; g.s.on('world:snapshot', (d) => ticks.push([performance.now(), d[0]]));
    let seq = 0; const stop = paced(20, () => g.s.emit('move:input', [++seq, 0]));
    await sleep(10_500); stop();
    const span = (ticks.at(-1)[0] - ticks[0][0]) / 1000;
    const rate = (ticks.length - 1) / span; const hz = (ticks.at(-1)[1] - ticks[0][1]) / span;
    check('MP-18', 'world:snapshot 20 ± 1 lần/giây trong 10 s', Math.abs(rate - 20) <= 1, `${rate.toFixed(2)} gói/s`);
    check('MP-18', 'tick server tăng 20 ± 1 Hz', Math.abs(hz - 20) <= 1, `${hz.toFixed(2)} Hz`);
    g.s.close();
  },

  async budget() { // client nhanh 1,5 lần: 30 input/s đều (PROTOCOL mục 7.2)
    const p = await player(); const g = await enterGame(p); const s = g.s;
    const xs = []; s.on('world:snapshot', (d) => xs.push([performance.now(), d[2][0]]));
    let seq = 0; const t0 = performance.now();
    const stop = paced(30, () => s.emit('move:input', [++seq, S.Buttons.RIGHT]));
    const kicked = await s.wait('kicked', 16_000); const sent = stop();
    console.log(`  đã gửi ${sent.n} input, ${sent.rate.toFixed(2)} input/s`);
    const ob = s.events.find((e) => e.name === 'error' && e.data?.code === 'INPUT_OVER_BUDGET');
    const rl = s.events.some((e) => e.name === 'error' && e.data?.code === 'RATE_LIMITED');
    const win = xs.filter(([t]) => t - t0 > 1000 && t - t0 < 6000);
    const speed = win.length > 2 ? (win.at(-1)[1] - win[0][1]) / ((win.at(-1)[0] - win[0][0]) / 1000) : NaN;
    check('AC-06', '30 input/s: không RATE_LIMITED; INPUT_OVER_BUDGET đầu tiên khoảng giây 2,5', !rl && ob && ob.t > 1500 && ob.t < 4500, `${errCodes(s).slice(0, 6).join(',')}`);
    check('AC-06', 'tốc độ ngang không vượt 220 px/s quá 5% (đo giây 1–6, có thể bị tường chặn)', speed <= 231, `${speed.toFixed(1)} px/s`);
    check('AC-06', 'bị kicked PROTOCOL_VIOLATION khoảng giây 11–12', kicked?.reason === 'PROTOCOL_VIOLATION', `${JSON.stringify(kicked)} @${((s.events.find((e) => e.name === 'kicked')?.t ?? 0) / 1000).toFixed(1)} s`);
    s.close();
  },

  async bucket() { // flood 1000 input/s (lớp 1 D-35)
    const p = await player(); const g = await enterGame(p); const s = g.s;
    let seq = 0; const stop = paced(1000, () => s.emit('move:input', [++seq, S.Buttons.RIGHT]));
    const kicked = await s.wait('kicked', 12_000); const sent = stop();
    console.log(`  đã gửi ${sent.n} input, ${sent.rate.toFixed(0)} input/s`);
    const k = s.events.find((e) => e.name === 'kicked');
    check('AC-05', 'flood 1000/s → error RATE_LIMITED', errCodes(s).some((c) => c.startsWith('RATE_LIMITED')), errCodes(s).slice(0, 5).join(','));
    check('AC-05', 'bị kicked PROTOCOL_VIOLATION trước 10 s (khoảng giây 5–6)', kicked?.reason === 'PROTOCOL_VIOLATION' && k.t < 10_000, `${JSON.stringify(kicked)} @${((k?.t ?? 0) / 1000).toFixed(1)} s`);
    s.close();
  },

  async maintenance() { // server đang MAINTENANCE_MODE=true; dùng token PLAYER tạo trước khi bật bảo trì
    const p = JSON.parse(readFileSync(opt('--player-file', 'm3-player.json'), 'utf8'));
    const s = connect(BASE, { auth: auth(p), origin: ORIGIN }); const r = await s.ready();
    check('AUTH-17', 'bảo trì: handshake PLAYER → connect_error MAINTENANCE', codeOf(r?.error) === 'MAINTENANCE', JSON.stringify(r?.error ?? 'connected'));
    s.close();
  },
  async prepare() { const p = await player(); writeFileSync(opt('--player-file', 'm3-player.json'), JSON.stringify(p)); check('AUTH-17', 'chuẩn bị PLAYER cho pha bảo trì', true, p.username); },

  // Phần Code báo tạm lệch sang M4 (SD-1, SD-2): chỉ ghi nhận hành vi thật để đối chiếu với tài liệu, không chấm đạt/lỗi M3.
  async sd() {
    const p = await player(); const g = await enterGame(p);
    const chat = await g.s.emitAck('chat:send', { channel: 'map', text: 'qa xin chao' }, 3000);
    const err = errCodes(g.s);
    console.log(`GHI NHẬN [SD-2] chat:send sau map:ready → ack ${JSON.stringify(chat)}; error event: ${err.join(',') || 'không'}`);
    results.push({ id: 'SD-2', name: 'chat:send sau map:ready (ghi nhận)', ok: true, detail: JSON.stringify(chat) });
    let seq = 0; for (let i = 0; i < 20; i++) { g.s.emit('move:input', [++seq, S.Buttons.RIGHT]); await sleep(50); }
    await sleep(300); const before = lastSelf(g.s);
    g.s.ws.close(); // đứt transport, KHÔNG gửi gói DISCONNECT của namespace (mất mạng)
    await sleep(1500);
    const db = sql(`select pos_x||','||pos_y from characters where id='${p.characterId}'`);
    const g2 = await enterGame(p);
    console.log(`GHI NHẬN [SD-1] đứt transport 1,5 s rồi nối lại: welcome.resumed=${g2.welcome?.resumed}, map:enter reason=${g2.enter?.reason}, spawn=${JSON.stringify(g2.enter?.spawn)}; vị trí trước khi đứt (${before?.x},${before?.y}); DB lúc đứt ${db}`);
    results.push({ id: 'SD-1', name: 'nối lại sau khi đứt transport 1,5 s (ghi nhận)', ok: true, detail: `resumed=${g2.welcome?.resumed} reason=${g2.enter?.reason} spawn=${JSON.stringify(g2.enter?.spawn)} trước=(${before?.x},${before?.y}) db=${db}` });
    check('NT1-51', 'mất kết nối: vị trí đã lưu DB và nối lại đúng vị trí cũ (không mất tiến trình)', Math.abs(Number(db.split(',')[0]) - before?.x) <= 12 && Math.abs(g2.enter?.spawn?.x - before?.x) <= 12, `db=${db} spawn=${JSON.stringify(g2.enter?.spawn)} trước=${before?.x}`);
    g2.s.close();
  },
};
function code(r) { return r.json?.error?.code ?? r.status; }

for (const c of CASES) { console.log(`\n== ${c}`); try { await cases[c](); } catch (e) { check(c, `ca ${c} ném lỗi`, false, e.stack?.split('\n').slice(0, 3).join(' | ')); } }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} đạt`);
if (opt('--out', null)) writeFileSync(opt('--out'), JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
