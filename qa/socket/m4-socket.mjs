#!/usr/bin/env node
// QA – hộp đen Socket.IO /game cho smoke M4 (multiplayer), viết từ PROTOCOL.md mục 2.8, 5.5, 5.9–5.15, 6.1, 8.3–8.5,
// D-02, D-09, D-10, D-11, D-26, D-32. Chạy từ thư mục gốc bản clone (đã build shared):
//   node qa/socket/m4-socket.mjs --cases see,aoi,chat,elsewhere,resume,grace,close [--out m4-socket.json]
//   node qa/socket/m4-socket.mjs --cases hold --state m4-hold.json   (vào game, đi tới vị trí, ghi file, chờ bị kick/ngắt)
//   node qa/socket/m4-socket.mjs --cases verify --state m4-hold.json (nối lại, so vị trí với file của bước hold)
// Server: NODE_ENV=development, RL_* nới cao, ngưỡng chat mặc định (5 tin/10 s), RECONNECT_GRACE_MS mặc định 10 000.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sleep } from '../lib/http.mjs';
import { connect } from '../lib/sio-raw.mjs';
import { loadMap, loadShared, planToX } from '../lib/route.mjs';
import { entitySamples, errCodes, lastSelf, makeGame, paced, sendPlan } from '../lib/game.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('--base', 'http://127.0.0.1:13000');
const ORIGIN = opt('--origin', 'http://localhost:15173');
const CASES = opt('--cases', 'see,aoi,chat,elsewhere,resume,grace,close').split(',');
const S = await loadShared('.');
const G = makeGame({ base: BASE, origin: ORIGIN, S });
const DV = loadMap(S, '.', 'dawn_village');
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail: String(detail).slice(0, 400) }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${name}${detail ? ' — ' + String(detail).slice(0, 260) : ''}`); };
const note = (id, name, detail) => { results.push({ id, name, ok: true, note: true, detail: String(detail) }); console.log(`GHI  [${id}] ${name} — ${detail}`); };
const spawnsOf = (s, eid) => s.events.filter((e) => e.name === 'entity:spawn' && e.data?.entities?.some((x) => x.eid === eid));
const despawnsOf = (s, eid) => s.events.filter((e) => e.name === 'entity:despawn' && e.data?.eids?.includes(eid));
const PUBLIC = ['eid', 'kind', 'name', 'race', 'level', 'appearance', 'x', 'y', 'anim', 'flags'];
/** Hai người cùng khu: A vào trước, B vào sau; trả eid của mỗi người theo góc nhìn người kia. */
async function pair() {
  const pa = await G.player(); const pb = await G.player();
  const a = await G.enterGame(pa); const b = await G.enterGame(pb);
  const sb = await a.s.wait('entity:spawn', 5000, (d) => d.entities?.some((x) => x.name === pb.name));
  const sa = await b.s.wait('entity:spawn', 5000, (d) => d.entities?.some((x) => x.name === pa.name));
  return { pa, pb, a, b, eidB: sb?.entities.find((x) => x.name === pb.name)?.eid, eidA: sa?.entities.find((x) => x.name === pa.name)?.eid, sa, sb };
}
/** Đứng yên ms ms, vẫn gửi input trung tính 20/s, nối tiếp seq của socket (seq phải tăng dần, PROTOCOL mục 7.1). */
const idle = (s, ms) => { const stop = paced(20, () => { s.__seq = (s.__seq ?? 0) + 1; s.emit('move:input', [s.__seq, 0]); }); return sleep(ms).then(stop); };

const cases = {
  async see() { // NT1-22, D-32: hai người cùng khu thấy nhau, chỉ trường công khai
    const pa = await G.player(); const a = await G.enterGame(pa);
    const pb = await G.player(); const tB = performance.now(); const b = await G.enterGame(pb);
    const got = await a.s.wait('entity:spawn', 5000, (d) => d.entities?.some((x) => x.name === pb.name));
    const ms = performance.now() - tB;
    const ent = got?.entities.find((x) => x.name === pb.name);
    const extra = ent ? Object.keys(ent).filter((k) => !PUBLIC.includes(k)) : ['(không có)'];
    check('MP-02', 'B vào sau A: A nhận entity:spawn của B ≤ 1 s kể từ lúc B bắt đầu kết nối (NT1-22)', got && ms <= 1000, `${ms.toFixed(0)} ms; ${JSON.stringify(ent)?.slice(0, 200)}`);
    check('MP-03', 'entity:spawn chỉ có trường công khai, không có id tài khoản/nhân vật, hp, exp (D-32)', ent && extra.length === 0 && !JSON.stringify(got).includes(pb.characterId) && !JSON.stringify(got).includes(pb.accountId), `trường thừa: ${extra.join(',') || 'không'}`);
    const back = await b.s.wait('entity:spawn', 3000, (d) => d.entities?.some((x) => x.name === pa.name));
    check('MP-02', 'B cũng nhận entity:spawn của A (người đã có sẵn)', back, JSON.stringify(back)?.slice(0, 120));
    const selfSpawn = b.s.events.some((e) => e.name === 'entity:spawn' && e.data.entities.some((x) => x.name === pb.name));
    check('MP-03', 'không bao giờ nhận entity:spawn của chính mình', !selfSpawn, '');
    a.s.close(); b.s.close();
  },

  async aoi() { // D-09: spawn khi |dx| ≤ 1000, despawn khi > 1200, hysteresis 200 px; quay lại đúng 1 spawn
    const { a, b, eidB, pb } = await pair();
    if (!eidB) { check('MP-04', 'chuẩn bị: A thấy B', false, ''); return; }
    const xA = lastSelf(a.s)?.x ?? DV.map.spawns[0].x;
    const go1 = planToX(S, DV, xA + 1350); // B ra xa quá 1200
    let seq = await sendPlan(b.s, go1.inputs);
    await idle(b.s, 600);
    const d1 = despawnsOf(a.s, eidB);
    const farX = lastSelf(b.s)?.x;
    check('MP-04', 'B đi xa > 1200 px → A nhận đúng 1 entity:despawn của B', d1.length === 1, `B x=${farX}, A x=${xA}, despawn ${d1.length}`);
    const sp0 = spawnsOf(a.s, eidB).length;
    const go2 = planToX(S, DV, xA + 1100, { st: go1.final }); // vào vùng 1000–1200: chưa spawn lại (hysteresis)
    seq = await sendPlan(b.s, go2.inputs); await idle(b.s, 600);
    check('MP-04', 'B về |dx| ≈ 1100 (giữa 1000 và 1200): chưa spawn lại (hysteresis)', spawnsOf(a.s, eidB).length === sp0, `B x=${lastSelf(b.s)?.x}`);
    const go3 = planToX(S, DV, xA + 600, { st: go2.final });
    seq = await sendPlan(b.s, go3.inputs); await idle(b.s, 600);
    const go4 = planToX(S, DV, xA + 1100, { st: go3.final }); // ra lại 1100: vẫn thấy (chưa quá 1200)
    seq = await sendPlan(b.s, go4.inputs); await idle(b.s, 600);
    const sp = spawnsOf(a.s, eidB).length - sp0; const d2 = despawnsOf(a.s, eidB).length;
    check('MP-04', 'B quay lại |dx| ≤ 1000 → đúng 1 entity:spawn; đi lại 600↔1100 không spawn/despawn thêm', sp === 1 && d2 === 1, `spawn mới ${sp}, tổng despawn ${d2}; B x=${lastSelf(b.s)?.x}`);
    const seen = entitySamples(a.s, eidB).at(-1);
    check('MP-04', 'snapshot của A có B ở vị trí gần vị trí server của B', seen && Math.abs(seen.x - lastSelf(b.s).x) <= 12, `A thấy ${JSON.stringify(seen)}, B tự báo x=${lastSelf(b.s)?.x}; ${pb.name}`);
    a.s.close(); b.s.close();
  },

  async chat() { // D-11, PROTOCOL 5.5, 11.4
    const { a, b, pa } = await pair();
    await sleep(300);
    const sends = [];
    for (let i = 1; i <= 6; i++) sends.push(a.s.emitAck('chat:send', { channel: 'map', text: `tin ${i}` }));
    const acks = await Promise.all(sends);
    const okN = acks.filter((x) => x?.ok === true).length; const rl = acks.find((x) => x?.code === 'RATE_LIMITED');
    check('CHAT-02', '6 tin liền: 5 ack ok, tin thứ 6 RATE_LIMITED kèm retryAfterMs (5 tin/10 s, D-11)', okN === 5 && rl && rl.retryAfterMs > 0 && rl.retryAfterMs <= 10_000, JSON.stringify(acks));
    await sleep(500);
    const got = b.s.events.filter((e) => e.name === 'chat:message' && e.data.channel === 'map');
    check('CHAT-01', 'B nhận đúng 5 chat:message, from = {eid, tên người gửi}, có ts', got.length === 5 && got.every((e) => e.data.from?.name === pa.name && Number.isInteger(e.data.from?.eid) && typeof e.data.ts === 'number'), JSON.stringify(got[0]?.data));
    const own = a.s.events.filter((e) => e.name === 'chat:message' && e.data.channel === 'map').length;
    check('CHAT-01', 'người gửi cũng nhận tin của mình (gửi cả instance)', own === 5, `A nhận ${own}`);
    const viol = errCodes(a.s);
    check('CHAT-02', 'RATE_LIMITED của chat chỉ qua ack, không có system:notice', !a.s.events.some((e) => e.name === 'system:notice' && /chat/i.test(JSON.stringify(e.data))), viol.join(','));
    const wait = rl?.retryAfterMs ?? 10_000; await sleep(wait + 200);
    const raw = '  <b>xin</b>\u0000​  chào\r\n\tbạn <img src=x onerror=alert(1)>  ';
    const want = '<b>xin</b> chào bạn <img src=x onerror=alert(1)>';
    const ack = await a.s.emitAck('chat:send', { channel: 'map', text: raw });
    const m = await b.s.wait('chat:message', 3000, (d) => d.text?.includes('xin'));
    check('CHAT-04', 'chuẩn hoá: bỏ ký tự điều khiển/zero-width, gộp khoảng trắng, trim; HTML giữ nguyên dạng chữ (escape ở client)', ack?.ok === true && m?.text === want, `ack=${JSON.stringify(ack)} text=${JSON.stringify(m?.text)}`);
    const empty = await a.s.emitAck('chat:send', { channel: 'map', text: ' ​\t ' });
    const long = await a.s.emitAck('chat:send', { channel: 'map', text: 'x'.repeat(201) });
    const exact = await a.s.emitAck('chat:send', { channel: 'map', text: 'ạ'.repeat(200) });
    check('CHAT-03', 'chỉ khoảng trắng/zero-width → CHAT_EMPTY; 201 ký tự → CHAT_TOO_LONG; 200 ký tự có dấu → ok', empty?.code === 'CHAT_EMPTY' && long?.code === 'CHAT_TOO_LONG' && exact?.ok === true, `${JSON.stringify(empty)} ${JSON.stringify(long)} ${JSON.stringify(exact)}`);
    const bad = await a.s.emitAck('chat:send', { channel: 'map', text: 'hi', from: { name: 'giả mạo' } });
    check('CHAT-06', 'payload có trường thừa (giả from) → INVALID_PAYLOAD; danh tính không lấy từ payload', bad?.code === 'INVALID_PAYLOAD', JSON.stringify(bad));
    const pc = await G.player(); const c = await G.enterGame(pc); // người ở map khác không nhận
    await sleep(300);
    const other = cases._otherInstance ? 0 : c.s.events.filter((e) => e.name === 'chat:message' && e.data.channel === 'map').length;
    note('CHAT-01', 'người vào sau không nhận lại tin cũ (không lưu lịch sử, D-11)', `C nhận ${other} tin cũ`);
    a.s.close(); b.s.close(); c.s.close();
  },

  async elsewhere() { // D-10: một socket mỗi tài khoản
    const { a, b, pa, eidA } = await pair();
    const a2 = await G.enterGame(pa); // cùng tài khoản, cùng nhân vật
    const k = await a.s.wait('kicked', 4000);
    check('MP-11', 'đăng nhập cùng nhân vật nơi khác → socket cũ nhận kicked LOGGED_IN_ELSEWHERE', k?.reason === 'LOGGED_IN_ELSEWHERE', JSON.stringify(k));
    check('MP-11', 'socket mới vào được; cùng nhân vật còn trong RAM → resume, B không thấy despawn', a2.welcome && a2.enter && despawnsOf(b.s, eidA).length === 0, `welcome.resumed=${a2.welcome?.resumed}, reason=${a2.enter?.reason}, despawn ở B: ${despawnsOf(b.s, eidA).length}`);
    const pa2 = await G.player({ acc: pa }); // nhân vật thứ hai cùng tài khoản
    const a3 = await G.enterGame(pa2);
    const k2 = await a2.s.wait('kicked', 4000);
    await sleep(600);
    check('MP-11', 'vào bằng nhân vật khác cùng tài khoản → socket cũ bị kick, nhân vật cũ bị gỡ (B nhận despawn)', k2?.reason === 'LOGGED_IN_ELSEWHERE' && despawnsOf(b.s, eidA).length === 1 && a3.welcome?.resumed === false, `kick=${JSON.stringify(k2)}, despawn ${despawnsOf(b.s, eidA).length}, resumed=${a3.welcome?.resumed}`);
    a3.s.close(); b.s.close();
  },

  async resume() { // D-10, D-26, PROTOCOL 2.8, 8.3: đứt transport < grace → LINKDEAD rồi resume, giữ eid và vị trí
    const { a, b, pa, eidA } = await pair();
    const go = planToX(S, DV, (lastSelf(a.s)?.x ?? 400) + 120); await sendPlan(a.s, go.inputs); await idle(a.s, 500);
    const before = lastSelf(a.s);
    a.s.ws.close(); // mất mạng: không gửi gói rời namespace
    await sleep(1500);
    const ld = entitySamples(b.s, eidA).at(-1);
    check('MP-08', 'đứt transport: B vẫn thấy A, cờ LINKDEAD (4) bật, không despawn', ld && (ld.flags & 4) === 4 && despawnsOf(b.s, eidA).length === 0, JSON.stringify(ld));
    await sleep(3500);
    const t0 = performance.now(); const a2 = await G.enterGame(pa);
    check('MP-08', 'nối lại sau 5 s: session:welcome resumed=true, map:enter reason resume, spawn = vị trí lúc đứt', a2.welcome?.resumed === true && a2.enter?.reason === 'resume' && Math.abs(a2.enter.spawn.x - before.x) <= 1, `resumed=${a2.welcome?.resumed} reason=${a2.enter?.reason} spawn=${JSON.stringify(a2.enter?.spawn)} trước=(${before.x},${before.y}); ${(performance.now() - t0).toFixed(0)} ms`);
    await idle(a2.s, 800);
    const after = entitySamples(b.s, eidA).at(-1);
    check('MP-08', 'sau resume: B thấy A hết cờ LINKDEAD, cùng eid, không spawn/despawn lại', after && (after.flags & 4) === 0 && spawnsOf(b.s, eidA).length === 1 && despawnsOf(b.s, eidA).length === 0, `${JSON.stringify(after)}; spawn ${spawnsOf(b.s, eidA).length}, despawn ${despawnsOf(b.s, eidA).length}`);
    a2.s.close(); b.s.close();
  },

  async grace() { // RECONNECT_GRACE_MS 10 s: quá hạn → gỡ, nối lại là login
    const { a, b, pa, eidA } = await pair();
    const before = lastSelf(a.s);
    const tCut = performance.now(); a.s.ws.close();
    const d = await b.s.wait('entity:despawn', 16_000, (x) => x.eids?.includes(eidA));
    const tD = (performance.now() - tCut) / 1000;
    check('MP-09', 'đứt transport quá 10 s: B nhận despawn của A sau khoảng 10 s (grace D-10)', d && tD >= 9.5 && tD <= 12, `${tD.toFixed(1)} s`);
    await sleep(500);
    const db = G.sql(`select pos_x||','||pos_y from characters where id='${pa.characterId}'`);
    const a2 = await G.enterGame(pa);
    check('MP-09', 'nối lại sau grace: resumed=false, reason login, vị trí = vị trí đã lưu lúc gỡ', a2.welcome?.resumed === false && a2.enter?.reason === 'login' && Math.abs(a2.enter.spawn.x - before.x) <= 32, `resumed=${a2.welcome?.resumed} reason=${a2.enter?.reason} spawn=${JSON.stringify(a2.enter?.spawn)} db=${db} trước=${before?.x}`);
    a2.s.close(); b.s.close();
  },

  async close() { // D-26: ngắt chủ động → gỡ ngay, không LINKDEAD
    const { a, b, eidA } = await pair();
    const t0 = performance.now(); a.s.close(); // gửi 41/game rồi đóng
    const d = await b.s.wait('entity:despawn', 5000, (x) => x.eids?.includes(eidA));
    const ms = performance.now() - t0;
    const flagged = entitySamples(b.s, eidA).some((x) => (x.flags & 4) === 4);
    check('MP-10', 'ngắt chủ động (client namespace disconnect) → B nhận despawn ≤ 1 s, chưa từng thấy LINKDEAD (D-26)', d && ms <= 1000 && !flagged, `${ms.toFixed(0)} ms, LINKDEAD=${flagged}`);
    b.s.close();
  },

  // ---- dùng cho kịch bản tắt server (qa/tools/m4-shutdown.ps1) ----
  async hold() {
    const stateFile = opt('--state', 'm4-hold.json');
    const p = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')).p : await G.player();
    const g = await G.enterGame(p);
    const walkMs = Number(opt('--walk-ms', '0'));
    let seq = 0;
    if (walkMs > 0) { // kịch bản sập: về x 600 rồi đi bộ sang phải đều 110 px/s tới khi server chết (≤ 25 s, chưa tới portal)
      const go = planToX(S, DV, 600, { st: null }); seq = await sendPlan(g.s, go.inputs);
      const stop = paced(20, () => g.s.emit('move:input', [++seq, S.Buttons.RIGHT | S.Buttons.WALK]));
      let nSnap = 0;
      g.s.on('world:snapshot', (d) => { const me = lastSelf(g.s); writeFileSync(stateFile + '.pos', JSON.stringify({ t: Date.now(), x: me.x, y: me.y })); if (++nSnap % 20 === 0) console.log(`WALK tick=${d[0]} ackSeq=${d[1]} seq=${seq} x=${me.x} lỗi=${errCodes(g.s).slice(-3).join(',')}`); });
      writeFileSync(stateFile, JSON.stringify({ p, enter: g.enter, ready: Date.now() }));
      await new Promise((r) => g.s.on('close', r)); stop();
    } else {
      const go = planToX(S, DV, 1234); seq = await sendPlan(g.s, go.inputs); await idle(g.s, 800);
      const me = lastSelf(g.s);
      writeFileSync(stateFile, JSON.stringify({ p, enter: g.enter, pos: me, ready: Date.now() }));
      console.log(`HOLD sẵn sàng tại (${me.x}, ${me.y})`);
      const k = await g.s.wait('kicked', 60_000); await g.s.wait('close', 20_000);
      const notices = g.s.events.filter((e) => e.name === 'system:notice' || (e.name === 'chat:message' && e.data.channel === 'system')).map((e) => e.data.text ?? e.data.kind);
      writeFileSync(stateFile, JSON.stringify({ p, enter: g.enter, pos: me, kicked: k ?? null, notices, closedAt: Date.now() }));
      console.log(`HOLD nhận kicked=${JSON.stringify(k)}; thông báo: ${notices.join(' | ')}`);
    }
  },
  async verify() {
    const st = JSON.parse(readFileSync(opt('--state', 'm4-hold.json'), 'utf8'));
    const last = existsSync(opt('--state', 'm4-hold.json') + '.pos') ? JSON.parse(readFileSync(opt('--state', 'm4-hold.json') + '.pos', 'utf8')) : st.pos;
    const g = await G.enterGame(st.p);
    const sp = g.enter?.spawn;
    const dx = Math.abs((sp?.x ?? NaN) - last.x);
    console.log(`VERIFY spawn=${JSON.stringify(sp)} reason=${g.enter?.reason} vị trí cuối trước khi tắt (${last.x}, ${last.y}) lệch ${dx.toFixed(1)} px`);
    writeFileSync(opt('--out-verify', 'm4-verify.json'), JSON.stringify({ spawn: sp, reason: g.enter?.reason, last, dx }));
    g.s.close();
  },
};

for (const c of CASES) { console.log(`\n== ${c}`); try { await cases[c](); } catch (e) { check(c, `ca ${c} ném lỗi`, false, e.stack?.split('\n').slice(0, 3).join(' | ')); } }
const failed = results.filter((r) => !r.ok).length;
if (!CASES.every((c) => ['hold', 'verify'].includes(c))) console.log(`\n${results.length - failed}/${results.length} đạt`);
if (opt('--out', null)) writeFileSync(opt('--out'), JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
