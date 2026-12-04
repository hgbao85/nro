#!/usr/bin/env node
// QA – hộp đen REST mốc M2: auth, phiên, quên mật khẩu, thông báo, nhân vật, chống gian lận (NT1-07..15, 41, 50).
// Chạy: node qa/api/m2-api.mjs --phase functional|ratelimit|maintenance [--base http://127.0.0.1:13000]
//   [--origin http://localhost:15173] [--mailpit http://localhost:18025] [--pg dwqa-postgres-1] [--out file.json]
// Pha functional cần server với: RL_* cao, LOGIN_LOCK_MIN=1, LOGIN_FAIL_WINDOW_MIN=1, RESET_TOKEN_TTL_MIN=1.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, cookieAttrs, lanIp, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const PHASE = opt('--phase', 'functional');
const BASE = opt('--base', 'http://127.0.0.1:13000');
const ORIGIN = opt('--origin', 'http://localhost:15173');
const MAILPIT = opt('--mailpit', 'http://localhost:18025');
const PG = opt('--pg', 'dwqa-postgres-1');
const A = api(BASE, { origin: ORIGIN });
const port = new URL(BASE).port;
const A6 = api(`http://[::1]:${port}`, { origin: ORIGIN });
const LAN = lanIp();
const AL = LAN ? api(`http://${LAN}:${port}`, { origin: ORIGIN }) : null;
const here = dirname(fileURLToPath(import.meta.url));
const listA = JSON.parse(readFileSync(join(here, '..', 'data', 'banned-words.json'), 'utf8')).listA.map((b) => Buffer.from(b, 'base64').toString('utf8'));

const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail: String(detail).slice(0, 300) }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${name}${detail ? ' — ' + String(detail).slice(0, 200) : ''}`); };
const sql = (q) => execFileSync('docker', ['exec', PG, 'psql', '-U', 'dw', '-d', 'dragonworld', '-Atc', q], { encoding: 'utf8' }).trim();
const code = (r) => r.json?.error?.code ?? r.status;
let termsVersion = '';
const PW = 'Qa-pass-' + uid() + uid();
const user = () => { const u = uid(); return { username: `qa_${u}_${Math.floor(Math.random() * 90 + 10)}`, email: `qa-${u}@dw.test`, password: PW }; };
async function register(u, client = A) { return client.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion }); }
async function login(u, rememberMe = true, client = A) { return client.post('/api/auth/login', { login: u.username, password: u.password, rememberMe }); }
async function newSession(u) { const r = await login(u); return { token: r.json?.accessToken, cookie: r.cookie, res: r }; }
const app = (o = {}) => ({ gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0, ...o });
const createChar = (token, name, race = 'HUMAN', appearance = app(), extra = {}) => A.post('/api/characters', { name, race, appearance, ...extra }, { token });

async function mailFor(email, sinceMs) {
  for (let i = 0; i < 25; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}`).then((x) => x.json());
    const m = (r.messages ?? []).filter((x) => Date.parse(x.Created) >= sinceMs - 2000);
    if (m.length) { const full = await fetch(`${MAILPIT}/api/v1/message/${m[0].ID}`).then((x) => x.json()); return { msg: full, ms: Date.now() - sinceMs, count: m.length }; }
    await sleep(200);
  }
  return null;
}

async function functional() {
  const t = await A.get('/api/public/terms');
  termsVersion = t.json?.version ?? '';
  check('AUTH-16', 'GET /api/public/terms có version, Cache-Control public', t.status === 200 && termsVersion && /max-age=300/.test(t.headers.get('cache-control') ?? ''), `${t.status} v=${termsVersion} cc=${t.headers.get('cache-control')}`);
  const st = await A.get('/api/public/status');
  const kinds = (st.json?.announcements ?? []).map((a) => a.kind).sort().join(',');
  check('AUTH-16', 'status: 1 MAINTENANCE + 1 EVENT đang bật, no-store', st.status === 200 && kinds === 'EVENT,MAINTENANCE' && /no-store/.test(st.headers.get('cache-control') ?? ''), `kinds=${kinds} cc=${st.headers.get('cache-control')} keys=${Object.keys(st.json ?? {})}`);

  // ---- NT1-07 đăng ký ----
  const u1 = user();
  const r1 = await register(u1);
  check('AUTH-01', 'đăng ký hợp lệ', r1.status === 201 || r1.status === 200, `${r1.status} ${JSON.stringify(r1.json).slice(0, 120)}`);
  const row = sql(`select password_hash||'|'||coalesce(terms_version,'')||'|'||(terms_accepted_at is not null) from accounts where username='${u1.username}'`);
  check('AUTH-01', 'hash $argon2id$v=19$m=19456,t=2,p=1, lưu termsVersion/termsAcceptedAt', row.startsWith('$argon2id$v=19$m=19456,t=2,p=1$') && row.includes(`|${termsVersion}|t`), row.replace(/\$[^$|]{20,}/g, '$…'));
  const base = () => ({ ...user(), acceptTerms: true, termsVersion });
  const bad = [
    ['username hoa', { username: 'QA_Upper1' }], ['username 3', { username: 'abc' }], ['username 21', { username: 'a'.repeat(21) }],
    ['username: ký tự lạ', { username: "qa'or1=1" }], ['username XSS', { username: '<img src=x>' }], ['email sai', { email: 'not-an-email' }],
    ['email 255', { email: 'a'.repeat(247) + '@dw.test' }], ['mật khẩu 7', { password: 'Abc123!' }], ['mật khẩu 129', { password: 'a'.repeat(129) }],
    ['termsVersion sai kiểu', { termsVersion: 123 }],
  ];
  for (const [n, o] of bad) { const r = await A.post('/api/auth/register', { ...base(), ...o }); check('AUTH-02', `register ${n} → 400 VALIDATION_FAILED`, r.status === 400 && code(r) === 'VALIDATION_FAILED', `${r.status} ${code(r)}`); }
  const big = await A.post('/api/auth/register', { ...base(), password: 'a'.repeat(10_000) });
  check('AUTH-02', 'mật khẩu 10 KB bị chặn trước khi hash (nhanh)', big.status === 400 && big.ms < 300, `${big.status} ${code(big)} ${big.ms.toFixed(0)} ms`);
  for (const [n, o, exp] of [['acceptTerms false', { acceptTerms: false }, 'TERMS_NOT_ACCEPTED'], ['thiếu acceptTerms', { acceptTerms: undefined }, 'TERMS_NOT_ACCEPTED'], ['termsVersion cũ', { termsVersion: 'old-0' }, 'TERMS_OUTDATED'], ['thừa role', { role: 'ADMIN' }, 'VALIDATION_FAILED'], ['thừa gold', { gold: 999 }, 'VALIDATION_FAILED']]) {
    const r = await A.post('/api/auth/register', { ...base(), ...o });
    check('AUTH-02/04', `register ${n} → ${exp}`, code(r) === exp, `${r.status} ${code(r)}`);
  }
  const ij = await A.postRaw('/api/auth/register', '{bad');
  check('SEC-06', 'JSON hỏng → 400 INVALID_JSON', ij.status === 400 && code(ij) === 'INVALID_JSON', `${ij.status} ${code(ij)}`);
  const tl = await A.postRaw('/api/auth/register', JSON.stringify({ x: 'a'.repeat(17_000) }));
  check('SEC-06', 'body > 16 KB → 413 PAYLOAD_TOO_LARGE', tl.status === 413, `${tl.status} ${code(tl)}`);
  const dupE = await register({ ...user(), email: u1.email.toUpperCase() });
  const dupU = await register({ ...user(), username: u1.username });
  check('AUTH-03', 'trùng email (khác hoa thường) → 409 EMAIL_TAKEN, trùng username → 409 USERNAME_TAKEN', code(dupE) === 'EMAIL_TAKEN' && code(dupU) === 'USERNAME_TAKEN', `${code(dupE)} / ${code(dupU)}`);
  const pe = user();
  const par = await Promise.all(Array.from({ length: 10 }, (_, i) => register({ ...pe, username: `${pe.username.slice(0, 15)}p${i}` })));
  check('AUTH-03', '10 request song song cùng email → đúng 1 tài khoản', par.filter((r) => r.status < 300).length === 1 && Number(sql(`select count(*) from accounts where email='${pe.email}'`)) === 1, par.map((r) => r.status).join(','));

  // ---- NT1-10 đăng nhập, cookie ----
  const l1 = await login(u1, true);
  const at = cookieAttrs(l1.setCookie);
  check('AUTH-05', 'login username → AuthResponse {accessToken, account{id,username,email,role}}', l1.status === 200 && l1.json?.accessToken && Object.keys(l1.json.account ?? {}).sort().join(',') === 'email,id,role,username', JSON.stringify(Object.keys(l1.json?.account ?? {})));
  check('AUTH-05', 'cookie dw_rt HttpOnly, SameSite=Strict, Path=/api/auth', at.httponly && /strict/i.test(at.samesite) && at.path === '/api/auth', l1.setCookie?.replace(/=v1\.[^;]+/, '=v1.…'));
  check('AUTH-09', 'ghi nhớ → Max-Age=2592000', Number(at['max-age']) === 2592000, `Max-Age=${at['max-age']}`);
  check('AUTH-10', 'định dạng v1.{sid}.{gen}.{nonce}.{mac}, 129–138 ký tự', /^v1\.[0-9a-f-]{36}\.\d+\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(l1.cookie ?? '') && l1.cookie.length >= 129 && l1.cookie.length <= 138, `len=${l1.cookie?.length}`);
  const l1e = await A.post('/api/auth/login', { login: u1.email.toUpperCase(), password: PW, rememberMe: false });
  check('AUTH-09', 'login email (hoa) được; không ghi nhớ → cookie phiên (không Max-Age/Expires)', l1e.status === 200 && !('max-age' in cookieAttrs(l1e.setCookie)) && !('expires' in cookieAttrs(l1e.setCookie)), l1e.setCookie?.replace(/=v1\.[^;]+/, '=v1.…'));
  const exp12 = sql(`select round(extract(epoch from (expires_at-created_at))/3600) from auth_sessions where id='${l1e.cookie?.split('.')[1]}'`);
  check('AUTH-09', 'phiên không ghi nhớ hết hạn sau 12 giờ', exp12 === '12', `${exp12} giờ`);
  const wp = await A.post('/api/auth/login', { login: u1.username, password: 'wrong-pass-1', rememberMe: true });
  const nx = await A.post('/api/auth/login', { login: 'qa_nobody_' + uid(), password: 'wrong-pass-1', rememberMe: true });
  check('AUTH-06', 'sai mật khẩu và tài khoản không tồn tại: cùng 401 INVALID_CREDENTIALS, cùng body', wp.status === 401 && nx.status === 401 && wp.text === nx.text, `${wp.text}`);
  const me = await A.get('/api/auth/me', { token: l1.json?.accessToken });
  check('AUTH-21', 'GET /api/auth/me chỉ trả AccountDto', me.status === 200 && Object.keys(me.json?.account ?? {}).sort().join(',') === 'email,id,role,username', JSON.stringify(me.json).slice(0, 120));
  for (const [n, tok] of [['không Bearer', undefined], ['sai chữ ký', l1.json.accessToken.slice(0, -3) + 'abc'], ['alg none', Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' + l1.json.accessToken.split('.')[1] + '.']]) {
    const r = await A.get('/api/characters', { token: tok });
    check('AUTH-18', `route cần auth, ${n} → 401 AUTH_INVALID, không stack`, r.status === 401 && code(r) === 'AUTH_INVALID' && !/stack|at \w+ \(/i.test(r.text), `${r.status} ${code(r)}`);
  }

  // ---- NT1-10, D-43 xoay vòng và dùng lại ----
  const s = await newSession(u1);
  const gens = [s.cookie];
  for (let i = 0; i < 3; i++) { const r = await A.post('/api/auth/refresh', undefined, { cookie: gens.at(-1) }); gens.push(r.cookie); if (i === 0) check('AUTH-09', 'sau refresh Max-Age = thời gian còn lại (≤ 2592000)', Number(cookieAttrs(r.setCookie)['max-age']) <= 2592000 && r.json?.account?.id, `Max-Age=${cookieAttrs(r.setCookie)['max-age']}`); }
  check('AUTH-10', 'mỗi lần refresh gen tăng 1', gens.map((c) => c?.split('.')[2]).join(',') === '0,1,2,3', gens.map((c) => c?.split('.')[2]).join(','));
  const noOrig = await A.post('/api/auth/refresh', undefined, { cookie: gens.at(-1), noOrigin: true });
  const evil = await A.post('/api/auth/refresh', undefined, { cookie: gens.at(-1), headers: { origin: 'http://evil.test' } });
  check('AUTH-20', 'refresh thiếu Origin / Origin lạ → 403 ORIGIN_FORBIDDEN', code(noOrig) === 'ORIGIN_FORBIDDEN' && code(evil) === 'ORIGIN_FORBIDDEN', `${noOrig.status} ${code(noOrig)} / ${evil.status} ${code(evil)}`);
  const mac = gens.at(-1).slice(0, -1) + (gens.at(-1).endsWith('A') ? 'B' : 'A');
  const badMac = await A.post('/api/auth/refresh', undefined, { cookie: mac });
  const p = gens.at(-1).split('.'); p[2] = String(Number(p[2]) + 1);
  const badGen = await A.post('/api/auth/refresh', undefined, { cookie: p.join('.') });
  const stillOk = await A.post('/api/auth/refresh', undefined, { cookie: gens.at(-1) });
  check('AUTH-10', 'MAC sai hoặc gen sửa → 401 REFRESH_INVALID, KHÔNG thu hồi phiên', code(badMac) === 'REFRESH_INVALID' && code(badGen) === 'REFRESH_INVALID' && stillOk.status === 200, `${code(badMac)} ${code(badGen)} sau đó ${stillOk.status}`);
  gens.push(stillOk.cookie);
  const reuse = await A.post('/api/auth/refresh', undefined, { cookie: gens[gens.length - 2] });
  const after = await A.post('/api/auth/refresh', undefined, { cookie: gens.at(-1) });
  const rr = sql(`select coalesce(revoke_reason::text,'')||'|'||(select count(*) from audit_logs where action='auth.refresh.reuse_detected') from auth_sessions where id='${gens[0].split('.')[1]}'`);
  check('AUTH-10', 'dùng lại token N−1 → 401, thu hồi cả phiên (token mới nhất cũng 401), audit reuse', code(reuse) === 'REFRESH_INVALID' && after.status === 401 && rr.startsWith('TOKEN_REUSE|') && Number(rr.split('|')[1]) > 0, `${code(reuse)} / ${after.status} / ${rr}`);
  const s2 = await newSession(u1); const g2 = [s2.cookie];
  for (let i = 0; i < 4; i++) g2.push((await A.post('/api/auth/refresh', undefined, { cookie: g2.at(-1) })).cookie);
  const old3 = await A.post('/api/auth/refresh', undefined, { cookie: g2[1] });
  const cur = await A.post('/api/auth/refresh', undefined, { cookie: g2.at(-1) });
  check('AUTH-10', 'dùng lại token N−3 cũng thu hồi phiên (D-43 mọi thế hệ)', code(old3) === 'REFRESH_INVALID' && cur.status === 401, `${code(old3)} / ${cur.status}`);
  const s3 = await newSession(u1);
  const [pa, pb] = await Promise.all([A.post('/api/auth/refresh', undefined, { cookie: s3.cookie }), A.post('/api/auth/refresh', undefined, { cookie: s3.cookie })]);
  check('AUTH-10', '2 refresh song song cùng token → đúng 1 thành công', [pa.status, pb.status].filter((x) => x === 200).length === 1, `${pa.status},${pb.status}`);

  // ---- NT1-50 đăng xuất ----
  const s4 = await newSession(u1); const other = await newSession(u1);
  const lo = await A.post('/api/auth/logout', undefined, { cookie: s4.cookie, token: s4.token });
  const loAttr = cookieAttrs(lo.setCookie);
  const ref = await A.post('/api/auth/refresh', undefined, { cookie: s4.cookie });
  const meOld = await A.get('/api/auth/me', { token: s4.token });
  const lo2 = await A.post('/api/auth/logout', undefined, { cookie: s4.cookie });
  const otherOk = await A.post('/api/auth/refresh', undefined, { cookie: other.cookie });
  check('AUTH-11', 'logout → 204, cookie Max-Age=0', lo.status === 204 && loAttr['max-age'] === '0', `${lo.status} ${lo.setCookie}`);
  check('AUTH-11', 'sau logout: refresh cũ 401 REFRESH_INVALID, access cũ 401 AUTH_INVALID ngay', code(ref) === 'REFRESH_INVALID' && meOld.status === 401 && code(meOld) === 'AUTH_INVALID', `${code(ref)} / ${meOld.status} ${code(meOld)}`);
  check('AUTH-11', 'logout lần 2 vẫn 204; phiên khác của cùng tài khoản vẫn refresh', lo2.status === 204 && otherOk.status === 200, `${lo2.status} / ${otherOk.status}`);

  // ---- NT1-11 quên mật khẩu ----
  const u2 = user(); await register(u2); const s5 = await newSession(u2);
  const t0 = Date.now();
  const f1 = await A.post('/api/auth/forgot-password', { email: u2.email });
  const fx = await A.post('/api/auth/forgot-password', { email: `nobody-${uid()}@dw.test` });
  check('AUTH-13', 'forgot: 200 {ok:true}, email không tồn tại cùng phản hồi', f1.status === 200 && f1.text === fx.text && fx.status === 200, `${f1.text} | ${fx.text}`);
  const mail = await mailFor(u2.email, t0);
  const link = (mail?.msg?.Text ?? '').match(/https?:\/\/\S*reset-password\?token=([A-Za-z0-9_-]+)/);
  check('AUTH-13', 'mail tới Mailpit ≤ 5 s, link PUBLIC_APP_URL/reset-password?token=<43>', mail && mail.ms <= 5000 && link && link[0].startsWith(ORIGIN) && link[1].length === 43, mail ? `${mail.ms} ms ${link?.[0]?.slice(0, 60)}…` : 'không có mail');
  const tok = link?.[1] ?? '';
  const NEWPW = 'Qa-new-' + uid() + uid();
  const tampered = await A.post('/api/auth/reset-password', { token: tok.slice(0, -1) + (tok.endsWith('A') ? 'B' : 'A'), newPassword: NEWPW });
  const rs = await A.post('/api/auth/reset-password', { token: tok, newPassword: NEWPW });
  const rs2 = await A.post('/api/auth/reset-password', { token: tok, newPassword: NEWPW + 'x' });
  const lnew = await A.post('/api/auth/login', { login: u2.username, password: NEWPW, rememberMe: true });
  const lold = await A.post('/api/auth/login', { login: u2.username, password: PW, rememberMe: true });
  const oldSess = await A.post('/api/auth/refresh', undefined, { cookie: s5.cookie });
  check('AUTH-14', 'token sửa 1 ký tự → 400 RESET_TOKEN_INVALID', code(tampered) === 'RESET_TOKEN_INVALID', `${tampered.status} ${code(tampered)}`);
  check('AUTH-13', 'reset 200; mật khẩu mới vào được, cũ 401', rs.status === 200 && lnew.status === 200 && lold.status === 401, `${rs.status} ${lnew.status} ${lold.status}`);
  check('AUTH-14', 'token dùng lần 2 → 400; phiên cũ bị thu hồi (refresh 401)', code(rs2) === 'RESET_TOKEN_INVALID' && oldSess.status === 401, `${code(rs2)} / ${oldSess.status}`);
  const t1 = Date.now(); await A.post('/api/auth/forgot-password', { email: u2.email }); const m1 = await mailFor(u2.email, t1);
  const tokA = (m1?.msg?.Text ?? '').match(/token=([A-Za-z0-9_-]{43})/)?.[1];
  await sleep(1500); const t2 = Date.now(); await A.post('/api/auth/forgot-password', { email: u2.email }); const m2 = await mailFor(u2.email, t2);
  const tokB = (m2?.msg?.Text ?? '').match(/token=([A-Za-z0-9_-]{43})/)?.[1];
  const useA = await A.post('/api/auth/reset-password', { token: tokA ?? '', newPassword: NEWPW + 'a' });
  check('AUTH-14', 'yêu cầu token mới vô hiệu token cũ', tokA && tokB && tokA !== tokB && code(useA) === 'RESET_TOKEN_INVALID', `${code(useA)}`);
  const f4 = await A.post('/api/auth/forgot-password', { email: u2.email });
  check('AUTH-15', 'forgot lần 4 trong giờ cho cùng email → 429 (3/giờ/email)', f4.status === 429 && f4.headers.get('retry-after'), `${f4.status} retry-after=${f4.headers.get('retry-after')}`);
  console.log('… chờ 62 s để token B hết hạn (RESET_TOKEN_TTL_MIN=1)'); await sleep(62_000);
  const useB = await A.post('/api/auth/reset-password', { token: tokB ?? '', newPassword: NEWPW + 'b' });
  check('AUTH-14', 'token quá RESET_TOKEN_TTL_MIN → 400 RESET_TOKEN_INVALID', code(useB) === 'RESET_TOKEN_INVALID', `${useB.status} ${code(useB)}`);

  // ---- NT1-08 khoá tạm (LOGIN_LOCK_MIN=1, LOGIN_FAIL_WINDOW_MIN=1), D-44 ----
  const u3 = user(); await register(u3); const pre = await newSession(u3);
  const clients = [A, A6, AL ?? A, A, A6];
  for (let i = 0; i < 5; i++) await clients[i].post('/api/auth/login', { login: u3.username, password: 'wrong-' + i, rememberMe: true });
  const locked = await login(u3);
  check('AUTH-07', '5 lần sai (từ 127.0.0.1, ::1, IP LAN) → lần 6 mật khẩu đúng 429 TOO_MANY_ATTEMPTS + Retry-After', locked.status === 429 && code(locked) === 'TOO_MANY_ATTEMPTS' && locked.headers.get('retry-after'), `${locked.status} ${code(locked)} retry-after=${locked.headers.get('retry-after')} lan=${LAN}`);
  const refLocked = await A.post('/api/auth/refresh', undefined, { cookie: pre.cookie });
  check('AUTH-07', 'đang bị khoá tạm vẫn refresh được (D-44)', refLocked.status === 200, `${refLocked.status} ${code(refLocked)}`);
  const nxName = 'qa_ghost_' + uid();
  for (let i = 0; i < 5; i++) await A.post('/api/auth/login', { login: nxName, password: 'x' + i, rememberMe: true });
  const nx6 = await A.post('/api/auth/login', { login: nxName, password: 'y', rememberMe: true });
  check('AUTH-07', 'tài khoản không tồn tại cũng bị "khoá" như thật (không dò được)', nx6.status === 429 && code(nx6) === 'TOO_MANY_ATTEMPTS', `${nx6.status} ${code(nx6)}`);
  const u4 = user(); await register(u4);
  for (let i = 0; i < 4; i++) await A.post('/api/auth/login', { login: u4.username, password: 'bad' + i, rememberMe: true });
  await login(u4);
  for (let i = 0; i < 4; i++) await A.post('/api/auth/login', { login: u4.username, password: 'bad' + i, rememberMe: true });
  const nolock = await login(u4);
  check('AUTH-07', 'chuỗi 4 sai → 1 đúng → 4 sai không bị khoá', nolock.status === 200, `${nolock.status} ${code(nolock)}`);
  console.log('… chờ 62 s hết khoá (LOGIN_LOCK_MIN=1)'); await sleep(62_000);
  const unl = await login(u3);
  check('AUTH-07', 'hết thời gian khoá → đăng nhập được', unl.status === 200, `${unl.status} ${code(unl)}`);

  // ---- Nhân vật NT1-13..15 ----
  const cu = user(); await register(cu); const cs = await newSession(cu);
  const races = { HUMAN: [200, 200], SPIRIT: [180, 280], BLOOD: [170, 180] };
  const made = [];
  for (const [race, [hp, ki]] of Object.entries(races)) {
    const g = race === 'SPIRIT' ? 'FEMALE' : 'MALE';
    const r = await createChar(cs.token, 'QA' + uid(), race, app({ gender: g, hairStyle: 3, hairColor: 2, outfitColor: 1 }));
    made.push(r.json?.character ?? r.json);
    const id = (r.json?.character ?? r.json)?.id;
    const db = id ? sql(`select hp||','||ki||','||level||','||map_id||','||(appearance->>'gender') from characters where id='${id}'`) : '';
    check('CHAR-01', `${race}/${g}: tạo được, HP/KI cấp 1 = ${hp}/${ki}, cấp 1, dawn_village`, r.status === 201 && db === `${hp},${ki},1,dawn_village,${g}`, `${r.status} ${db}`);
  }
  const lst = await A.get('/api/characters', { token: cs.token });
  check('CHAR-08', 'danh sách: 3 nhân vật, maxCharacters 3, sắp createdAt tăng dần', lst.json?.characters?.length === 3 && lst.json?.maxCharacters === 3 && lst.json.characters.every((c, i, a) => i === 0 || a[i - 1].createdAt <= c.createdAt), `${lst.json?.characters?.length} max=${lst.json?.maxCharacters}`);
  const fourth = await createChar(cs.token, 'QA' + uid());
  check('CHAR-07', 'nhân vật thứ 4 → 409 CHARACTER_LIMIT', fourth.status === 409 && code(fourth) === 'CHARACTER_LIMIT', `${fourth.status} ${code(fourth)}`);
  const nu = user(); await register(nu); const ns = await newSession(nu);
  await createChar(ns.token, 'QA' + uid()); await createChar(ns.token, 'QA' + uid());
  const par10 = await Promise.all(Array.from({ length: 10 }, () => createChar(ns.token, 'QA' + uid())));
  const okN = par10.filter((r) => r.status === 201).length;
  check('CHAR-07', '10 request tạo song song khi đang có 2 → đúng 1 thành công, tổng 3', okN === 1 && Number(sql(`select count(*) from characters c join accounts a on a.id=c.account_id where a.username='${nu.username}' and c.deleted_at is null`)) === 3, `ok=${okN} codes=${[...new Set(par10.map((r) => code(r)))].join(',')}`);
  const nn = user(); await register(nn); const nsx = await newSession(nn);
  const nameSame = 'QAsame' + uid().slice(0, 4);
  const parName = await Promise.all(Array.from({ length: 10 }, (_, i) => createChar(i % 2 ? nsx.token : ns.token, nameSame)));
  check('CHAR-04', '10 request song song cùng tên (2 tài khoản) → tối đa 1 thành công', parName.filter((r) => r.status === 201).length <= 1, parName.map((r) => code(r)).join(','));
  // luật tên
  const nameRules = [
    ['2 ký tự', 'Ab', 'NAME_INVALID'], ['17 ký tự', 'A'.repeat(17), 'NAME_INVALID'], ['khoảng trắng giữa', 'Qa Tester', 'NAME_INVALID'], ['ký tự đặc biệt', 'Qa-test!', 'NAME_INVALID'],
    ['XSS', '<img src=x onerror=alert(1)>', 'NAME_INVALID'], ['SQL', "' OR 1=1--", 'NAME_INVALID'], ['Cyrillic', 'Qаtest', 'NAME_INVALID'], ['số mũ', 'Qatest²', 'NAME_INVALID'], ['La Mã', 'QatestⅫ', 'NAME_INVALID'], ['emoji', 'Qa😀test', 'NAME_INVALID'], ['zero-width', 'Qa​test', 'NAME_INVALID'],
    ['raw > 64', 'a'.repeat(65), 'VALIDATION_FAILED'],
    ...['admin', 'Admin', 'G_M', 'Moderator', 'System', 'server', 'support', 'DragonWorld', 'npc', 'NULL', 'undefined', 'bot7', 'Bot_123', 'Àdmin', 'Ad_min'].map((n) => [`dành riêng ${n}`, n, 'NAME_RESERVED']),
    ...listA.filter((w) => w.replace(/\s/g, '').length <= 13).slice(0, 8).map((w, i) => [`Danh sách A #${i + 1}`, `Q${w.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^A-Za-z0-9]/g, '')}x`, 'NAME_RESERVED']),
  ];
  const vu = user(); await register(vu); const vs = await newSession(vu);
  for (const [n, name, exp] of nameRules) {
    const r = await createChar(vs.token, name);
    const label = n.startsWith('Danh sách A') ? n : `${n} (${JSON.stringify(name).slice(0, 20)})`;
    check(exp === 'NAME_RESERVED' ? 'CHAR-03' : exp === 'VALIDATION_FAILED' ? 'CHAR-03' : 'CHAR-15', `tên ${label} → ${exp}`, code(r) === exp && r.status === 400, `${r.status} ${code(r)}`);
    if (r.status === 201) await A.del(`/api/characters/${(r.json?.character ?? r.json).id}`, { confirmName: (r.json?.character ?? r.json).name }, { token: vs.token });
  }
  for (const name of ['admin_vn', 'myadmin', 'Admin2', 'Botanist']) {
    const r = await createChar(vs.token, name + uid().slice(0, 2));
    check('CHAR-03', `tên chứa một phần tên dành riêng "${name}" được phép`, r.status === 201, `${r.status} ${code(r)}`);
    if (r.status === 201) await A.del(`/api/characters/${(r.json?.character ?? r.json).id}`, { confirmName: (r.json?.character ?? r.json).name }, { token: vs.token });
  }
  const viet = 'Ánh' + uid().slice(0, 3);
  const rv = await createChar(vs.token, '  ' + viet.normalize('NFD') + '  ');
  const dupCase = await createChar(vs.token, viet.toUpperCase());
  check('CHAR-04', 'tên tiếng Việt NFD + khoảng trắng được trim/NFC; trùng khác hoa thường → 409 NAME_TAKEN', rv.status === 201 && (rv.json?.character ?? rv.json)?.name === viet.normalize('NFC') && code(dupCase) === 'NAME_TAKEN', `${rv.status} name=${(rv.json?.character ?? rv.json)?.name} / ${code(dupCase)}`);
  for (const [n, a, extra] of [['race lạ', null, { race: 'ABC' }], ['hairStyle 4', app({ hairStyle: 4 }), {}], ['outfitColor 3', app({ outfitColor: 3 }), {}], ['thiếu gender', { hairStyle: 0, hairColor: 0, outfitColor: 0 }, {}], ['gender male', app({ gender: 'male' }), {}], ['thừa hp', app(), { hp: 99999 }], ['thừa mapId', app(), { mapId: 'windy_meadow' }]]) {
    const r = await A.post('/api/characters', { name: 'QA' + uid(), race: 'HUMAN', appearance: a ?? app(), ...extra }, { token: vs.token });
    check('CHAR-05/06', `tạo nhân vật ${n} → 400 VALIDATION_FAILED`, r.status === 400 && code(r) === 'VALIDATION_FAILED', `${r.status} ${code(r)}`);
  }
  // xoá mềm, IDOR
  const victim = made[0];
  const idor = await A.del(`/api/characters/${victim.id}`, { confirmName: victim.name }, { token: vs.token });
  const ghost = await A.del(`/api/characters/00000000-0000-4000-8000-000000000000`, { confirmName: 'x' }, { token: cs.token });
  check('CHAR-11', 'xoá nhân vật của tài khoản khác → 404 CHARACTER_NOT_FOUND, giống id không tồn tại', idor.status === 404 && code(idor) === 'CHARACTER_NOT_FOUND' && idor.text === ghost.text, `${idor.status} ${code(idor)}`);
  const wrongCase = await A.del(`/api/characters/${victim.id}`, { confirmName: victim.name.toLowerCase() }, { token: cs.token });
  const okDel = await A.del(`/api/characters/${victim.id}`, { confirmName: ` ${victim.name} ` }, { token: cs.token });
  const reuseName = await createChar(cs.token, victim.name);
  check('CHAR-10', 'confirmName sai hoa thường → 400 CONFIRM_NAME_MISMATCH; đúng (có trim) → 204; tạo lại cùng tên ngay', code(wrongCase) === 'CONFIRM_NAME_MISMATCH' && okDel.status === 204 && reuseName.status === 201, `${code(wrongCase)} / ${okDel.status} / ${reuseName.status} ${code(reuseName)}`);
  const hdr = await A.get('/api/characters', { token: cs.token });
  check('SEC-03', 'header nosniff, không X-Powered-By', hdr.headers.get('x-content-type-options') === 'nosniff' && !hdr.headers.get('x-powered-by'), `${hdr.headers.get('x-content-type-options')} / ${hdr.headers.get('x-powered-by')}`);
  const sqlLogin = await A.post('/api/auth/login', { login: "admin' OR '1'='1", password: "' OR 1=1--", rememberMe: false });
  check('SEC-01', 'SQLi ở login → 401 INVALID_CREDENTIALS, không 500', sqlLogin.status === 401, `${sqlLogin.status} ${code(sqlLogin)}`);
}

async function ratelimit() {
  const t = await A.get('/api/public/terms'); termsVersion = t.json?.version ?? '';
  const regs = [];
  for (let i = 0; i < 6; i++) regs.push(await register(user()));
  check('AUTH-08', 'register 5/giờ/IP: lần 6 → 429 RATE_LIMITED + Retry-After', regs.slice(0, 5).every((r) => r.status === 201) && regs[5].status === 429 && code(regs[5]) === 'RATE_LIMITED' && regs[5].headers.get('retry-after'), regs.map((r) => r.status).join(',') + ` retry-after=${regs[5].headers.get('retry-after')}`);
  const xff = await A.post('/api/auth/register', { ...user(), acceptTerms: true, termsVersion }, { headers: { 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.1.1`, 'x-real-ip': '10.9.9.9' } });
  check('AUTH-08', 'X-Forwarded-For giả không né được', xff.status === 429, `${xff.status}`);
  const other = await register(user(), A6);
  check('AUTH-08', 'giới hạn theo IP: từ ::1 vẫn đăng ký được', other.status === 201, `${other.status} ${code(other)}`);
  const lg = [];
  for (let i = 0; i < 21; i++) lg.push(await A.post('/api/auth/login', { login: 'qa_rl_' + uid(), password: 'x', rememberMe: false }));
  check('AUTH-08', 'login 20/10 phút/IP: lần 21 → 429 RATE_LIMITED', lg.slice(0, 20).every((r) => r.status === 401 || code(r) === 'TOO_MANY_ATTEMPTS') && lg[20].status === 429 && code(lg[20]) === 'RATE_LIMITED', lg.map((r) => r.status).join(','));
  const sts = [];
  for (let i = 0; i < 61; i++) sts.push((await A.get('/api/public/status')).status);
  check('AUTH-08', 'status 60/phút/IP: lần 61 → 429', sts.slice(0, 60).every((s) => s === 200) && sts[60] === 429, `${sts.filter((s) => s === 200).length}×200, cuối ${sts[60]}`);
}

async function maintenance() {
  const t = await A.get('/api/public/terms'); termsVersion = t.json?.version ?? '';
  const reg = await register(user());
  check('AUTH-17', 'bảo trì: đăng ký → 503 MAINTENANCE', reg.status === 503 && code(reg) === 'MAINTENANCE', `${reg.status} ${code(reg)}`);
  const creds = JSON.parse(readFileSync(opt('--creds', 'qa-creds.json'), 'utf8'));
  const pl = await A.post('/api/auth/login', { login: creds.player.username, password: creds.player.password, rememberMe: true });
  check('AUTH-17', 'bảo trì: PLAYER đăng nhập → 503 MAINTENANCE', pl.status === 503 && code(pl) === 'MAINTENANCE', `${pl.status} ${code(pl)}`);
  const ad = await A.post('/api/auth/login', { login: 'admin', password: creds.adminPassword, rememberMe: false });
  check('AUTH-17', 'bảo trì: ADMIN vẫn đăng nhập được', ad.status === 200 && ad.json?.account?.role === 'ADMIN', `${ad.status} ${code(ad)}`);
  const rf = await A.post('/api/auth/refresh', undefined, { cookie: creds.player.cookie });
  check('AUTH-17', 'bảo trì: refresh của PLAYER → 503, không Set-Cookie (không xoay)', rf.status === 503 && !rf.setCookie, `${rf.status} ${code(rf)} setCookie=${Boolean(rf.setCookie)}`);
  writeFileSync(opt('--creds', 'qa-creds.json'), JSON.stringify(creds));
}

async function prepareMaintenance() {
  const t = await A.get('/api/public/terms'); termsVersion = t.json?.version ?? '';
  const u = user(); await register(u); const s = await newSession(u);
  writeFileSync(opt('--creds', 'qa-creds.json'), JSON.stringify({ player: { ...u, cookie: s.cookie }, adminPassword: opt('--admin-password', '') }));
  check('AUTH-17', 'chuẩn bị: PLAYER có cookie trước khi bật bảo trì', Boolean(s.cookie), u.username);
}
async function afterMaintenance() {
  const creds = JSON.parse(readFileSync(opt('--creds', 'qa-creds.json'), 'utf8'));
  const rf = await A.post('/api/auth/refresh', undefined, { cookie: creds.player.cookie });
  check('AUTH-17', 'tắt bảo trì: chính cookie cũ refresh được (D-43)', rf.status === 200, `${rf.status} ${code(rf)}`);
  sql(`update accounts set status='BANNED' where username='${creds.player.username}'`);
  const rb = await A.post('/api/auth/refresh', undefined, { cookie: rf.cookie });
  const lb = await A.post('/api/auth/login', { login: creds.player.username, password: creds.player.password, rememberMe: true });
  check('AUTH-17', 'BANNED: refresh → 403 ACCOUNT_BANNED không xoay; login đúng mật khẩu → 403', rb.status === 403 && code(rb) === 'ACCOUNT_BANNED' && !rb.setCookie && lb.status === 403, `${rb.status} ${code(rb)} / ${lb.status} ${code(lb)}`);
}

const phases = { functional, ratelimit, maintenance, prepare: prepareMaintenance, after: afterMaintenance };
await phases[PHASE]();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${PHASE}: ${results.length - failed}/${results.length} đạt`);
if (opt('--out', null)) writeFileSync(opt('--out'), JSON.stringify({ phase: PHASE, base: BASE, results }, null, 2));
process.exit(failed ? 1 : 0);
