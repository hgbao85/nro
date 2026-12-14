// QA – hàm dùng chung cho script hộp đen Socket.IO /game (từ M4): tạo người chơi qua REST, vào game, gửi input theo lịch.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { api, sleep, uid } from './http.mjs';
import { connect, decodeJwt } from './sio-raw.mjs';

export function makeGame({ base, origin, S, pg = 'dwqa-postgres-1', envFile = 'apps/server/.env' }) {
  const A = api(base, { origin });
  const PW = 'Qa-pass-' + uid() + uid();
  let termsVersion = null;
  const envVal = (k) => (readFileSync(envFile, 'utf8').match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();
  const sql = (q) => execFileSync('docker', ['exec', pg, 'psql', '-U', 'dw', '-d', 'dragonworld', '-Atc', q], { encoding: 'utf8' }).trim();

  /** Tài khoản mới + 1 nhân vật (hoặc thêm nhân vật vào tài khoản có sẵn qua `acc`). */
  async function player({ race = 'HUMAN', acc = null, prefix = 'qa_m4' } = {}) {
    termsVersion ??= (await A.get('/api/public/terms')).json?.version;
    let u = acc;
    if (!u) {
      u = { username: `${prefix}_${uid()}`, email: `${prefix.replace(/_/g, '-')}-${uid()}@dw.test`, password: PW };
      const r = await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion });
      u.token = r.json?.accessToken; u.cookie = r.cookie;
      if (!u.token) throw new Error(`đăng ký lỗi ${r.status}`);
    }
    const name = 'QA' + uid();
    const c = await A.post('/api/characters', { name, race, appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token: u.token });
    const ch = c.json?.character ?? c.json;
    if (!ch?.id) throw new Error(`tạo nhân vật lỗi ${c.status}`);
    return { ...u, characterId: ch.id, name, accountId: decodeJwt(u.token).sub };
  }
  const auth = (p, o = {}) => ({ token: p.token, characterId: p.characterId, protocolVersion: S.PROTOCOL_VERSION, clientVersion: '0.1.0', ...o });
  async function enterGame(p, { sendReady = true, o = {} } = {}) {
    const s = connect(base, { auth: auth(p, o), origin });
    const r = await s.ready();
    if (r?.error) return { s, error: r.error };
    const welcome = await s.wait('session:welcome', 8000);
    const enter = await s.wait('map:enter', 8000);
    let ack = null;
    if (sendReady && enter) ack = await s.emitAck('map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
    return { s, welcome, enter, ack };
  }
  return { A, PW, envVal, sql, player, auth, enterGame };
}

/** Gửi `perSec` gói/s theo lịch t0 + i/perSec (bù gói trễ; trên Windows setInterval(33 ms) chỉ ~21 lần/s). */
export function paced(perSec, send) {
  const t0 = performance.now(); let n = 0;
  const iv = setInterval(() => { const due = Math.floor(((performance.now() - t0) * perSec) / 1000); while (n < due) { send(); n++; } }, 5);
  return () => { clearInterval(iv); return { n, rate: n / ((performance.now() - t0) / 1000) }; };
}
/** Gửi chuỗi buttons đều 20 input/s theo mốc t0 + i·50 ms. Trả seq cuối. */
export async function sendPlan(s, inputs, seq0 = null) {
  const t0 = performance.now(); let seq = seq0 ?? s.__seq ?? 0;
  for (let i = 0; i < inputs.length; i++) {
    const wait = t0 + i * 50 - performance.now();
    if (wait > 0) await sleep(wait);
    s.emit('move:input', [++seq, inputs[i]]);
  }
  s.__seq = seq;
  return seq;
}
export const selfOf = (snap) => (Array.isArray(snap) ? { tick: snap[0], ack: snap[1], x: snap[2]?.[0], y: snap[2]?.[1] } : null);
export const lastSelf = (s) => { const e = [...s.events].reverse().find((x) => x.name === 'world:snapshot'); return e ? selfOf(e.data) : null; };
export const errCodes = (s) => s.events.filter((e) => e.name === 'error').map((e) => `${e.data?.code}@${(e.t / 1000).toFixed(1)}s`);
/** Mẫu của entity `eid` trong các snapshot (entities: [eid, x, y, anim, flags, ...] theo PROTOCOL mục 6.1). */
export const entitySamples = (s, eid) => s.events.filter((e) => e.name === 'world:snapshot').flatMap((e) => (e.data?.[3] ?? []).filter((x) => x[0] === eid).map((x) => ({ t: e.t, tick: e.data[0], x: x[1], y: x[2], flags: x[4] })));
