#!/usr/bin/env node
// QA – tái hiện: nhiều yêu cầu quên mật khẩu đồng thời cho cùng email → thư tới sai thứ tự, thư tới CUỐI mang token đã
// bị vô hiệu (PROTOCOL.md mục 10.5: "chỉ link trong email mới nhất còn dùng được"; A-182).
// Mỗi vòng: tài khoản mới, bắn --n yêu cầu cùng lúc, chờ đủ --n thư trong Mailpit, xếp theo thời điểm Mailpit nhận,
// thử đặt lại mật khẩu bằng token của thư tới cuối. Lỗi RESET_TOKEN_INVALID = tái hiện được; khi đó dò token còn hiệu lực.
// Server cần RL_FORGOT_PER_HOUR_PER_IP và RL_RESET_PER_HOUR_PER_IP cao (mặc định 10/giờ/IP); --n > 3 cần nới RL_FORGOT_PER_HOUR_PER_EMAIL.
// Chỉ tính là tái hiện khi đặt lại bằng token của thư tới cuối trả RESET_TOKEN_INVALID (429 hay lỗi khác: không kết luận).
//   node qa/api/m3-reset-race.mjs [--api http://127.0.0.1:13000] [--origin http://localhost:15173] \
//        [--mailpit http://localhost:18025] [--rounds 10] [--n 3] [--out m3-reset-race.json]
import { writeFileSync } from 'node:fs';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: opt('--origin', 'http://localhost:15173') });
const MAILPIT = opt('--mailpit', 'http://localhost:18025');
const ROUNDS = Number(opt('--rounds', '10')); const N = Number(opt('--n', '3'));
const tv = (await A.get('/api/public/terms')).json?.version;
const code = (r) => r.json?.error?.code ?? r.status;

async function mails(email, want, timeoutMs = 20_000) {
  const t0 = Date.now();
  for (;;) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + email)}&limit=50`).then((x) => x.json());
    const list = r.messages ?? [];
    if (list.length >= want || Date.now() - t0 > timeoutMs) {
      const full = await Promise.all(list.map(async (m) => {
        const f = await fetch(`${MAILPIT}/api/v1/message/${m.ID}`).then((x) => x.json());
        const token = (f.Text ?? '').match(/reset-password\?token=([A-Za-z0-9_-]+)/)?.[1] ?? null;
        return { id: m.ID, created: m.Created, date: f.Date, token };
      }));
      // Xếp theo thời gian số: Mailpit bỏ số 0 cuối của phần mili giây (20.500 → "20.5Z"), so chuỗi sẽ sai thứ tự.
      return full.sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
    }
    await sleep(200);
  }
}

const rounds = [];
for (let i = 1; i <= ROUNDS; i++) {
  const u = { username: `qa_rr_${uid()}`, email: `qa-rr-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const reg = await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv });
  if (reg.status !== 201) { console.log(`vòng ${i}: đăng ký lỗi ${reg.status} ${code(reg)}`); break; }
  const sent = await Promise.all(Array.from({ length: N }, () => A.post('/api/auth/forgot-password', { email: u.email })));
  const ms = await mails(u.email, N);
  const tokens = ms.map((m) => m.token);
  const last = ms.at(-1);
  const sameMs = new Set(ms.map((m) => m.created)).size < ms.length;
  const sameDateHeader = new Set(ms.map((m) => m.date)).size < ms.length;
  const r = await A.post('/api/auth/reset-password', { token: last?.token ?? '', newPassword: u.password + 'L' });
  let validIdx = r.status === 200 ? ms.length - 1 : null;
  if (r.status !== 200) {
    for (let k = ms.length - 2; k >= 0; k--) {
      const t = await A.post('/api/auth/reset-password', { token: ms[k].token ?? '', newPassword: u.password + k });
      if (t.status === 200) { validIdx = k; break; }
    }
  }
  const reproduced = r.status === 200 ? false : code(r) === 'RESET_TOKEN_INVALID' ? true : null; // null: không kết luận (429, lỗi khác)
  const rec = { round: i, sent: sent.map((s) => s.status), mails: ms.length, distinctTokens: new Set(tokens).size, created: ms.map((m) => m.created), dateHeaders: ms.map((m) => m.date), lastMailReset: `${r.status} ${code(r)}`, validMailIndex: validIdx, reproduced, sameMs, sameDateHeader };
  rounds.push(rec);
  console.log(`vòng ${i}: ${N} yêu cầu ${rec.sent.join(',')}; ${rec.mails} thư, ${rec.distinctTokens} token; thư tới cuối → ${rec.lastMailReset}; thư còn hiệu lực là thư thứ ${validIdx === null ? 'không có' : validIdx + 1}/${ms.length} theo thứ tự tới${sameMs ? '; có thư trùng mốc ms' : ''}${sameDateHeader ? '; header Date trùng nhau' : ''}`);
}
const rep = rounds.filter((x) => x.reproduced === true).length; const unk = rounds.filter((x) => x.reproduced === null).length;
console.log(`\nTÁI HIỆN ${rep}/${rounds.length} vòng (thư tới cuối mang token đã bị vô hiệu); không kết luận được ${unk} vòng (429 hoặc lỗi khác)`);
writeFileSync(opt('--out', 'm3-reset-race.json'), JSON.stringify({ n: N, rounds }, null, 2));
process.exit(0);
