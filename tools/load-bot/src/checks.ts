// Danh sách kiểm của phán định lượt tải (P1-53): mỗi kiểm có giá trị đo, ngưỡng dạng chữ, kết quả (null = thiếu số đo)
// và cờ cổng/tham khảo. Giá trị so ngưỡng luôn là số chưa làm tròn; chỉ phần hiển thị được làm tròn.
import type { AgreementReport, BotsReport, Check, CriterionId, Incident, ObserverReport, ServerReport } from './report';
import { round3 } from './stats';
import {
  AGREEMENT_MAX_REL_DIFF,
  DOWN_MAX_BYTES_PER_SEC,
  INFO_INPUT_QUEUE_P95_MAX,
  INFO_OVERRUN_MAX,
  INFO_SNAPSHOTS_PER_SEC_MIN,
  OBSERVER_LAST_SAMPLE_MAX_MS,
  OBSERVER_MISSING_SAMPLES_MAX,
  SOFTWARE_RENDERER,
  TICK_HZ_MAX,
  TICK_HZ_MIN,
  TICK_P99_MAX_MS,
  TICK_WINDOW_MAX_MISSED_POLLS,
  TICK_WINDOW_MS,
  UP_MAX_BYTES_PER_SEC,
} from './thresholds';

export type Owner = CriterionId | 'info';

const inRange = (v: number, lo: number, hi: number): boolean => v >= lo && v <= hi;

function check(
  id: string,
  criterion: Owner,
  label: string,
  value: number | string | null,
  limit: string,
  pass: boolean | null,
  gate = true,
): Check {
  return { id, criterion, label, value, limit, pass, gate: criterion === 'info' ? false : gate };
}

/** Mọi cửa sổ 10 s trong ngưỡng; cửa sổ ngoài ngưỡng → trượt; cửa sổ gộp qua lần đọc metrics bị lỡ → thiếu số đo. */
function tickWindowsOk(s: ServerReport | null, longWindowMs: number): boolean | null {
  if (s === null) return null;
  if (s.windows.length === 0 || s.windows.some((x) => !inRange(x.tickHz, TICK_HZ_MIN, TICK_HZ_MAX))) return false;
  return s.windows.some((x) => x.windowMs > longWindowMs) ? null : true;
}

export function serverChecks(
  s: ServerReport | null,
  b: BotsReport | null,
  owner: Owner,
  gate: boolean,
  pollMs: number,
): Check[] {
  const w = s?.whole ?? null;
  const hz = s?.windows.map((x) => x.tickHz) ?? [];
  const hzRange = hz.length === 0 ? null : `${Math.min(...hz).toFixed(2)}–${Math.max(...hz).toFixed(2)}`;
  const longWindowMs = TICK_WINDOW_MS + TICK_WINDOW_MAX_MISSED_POLLS * pollMs;
  const hzOk = tickWindowsOk(s, longWindowMs);
  const down = b?.downPerSec.max ?? null;
  const up = b?.upPerSec.max ?? null;
  return [
    check(
      'tick-hz-windows',
      owner,
      'tick Hz mọi cửa sổ 10 s (cửa sổ dài hơn vì lỡ lần đọc metrics → thiếu số đo)',
      hzRange,
      `${TICK_HZ_MIN}–${TICK_HZ_MAX}, mỗi cửa sổ ≤ ${longWindowMs} ms`,
      hzOk,
      gate,
    ),
    check(
      'tick-hz-mean',
      owner,
      'tick Hz trung bình cả cửa sổ đo',
      w?.tickHz ?? null,
      `${TICK_HZ_MIN}–${TICK_HZ_MAX}`,
      w === null ? null : inRange(w.tickHz, TICK_HZ_MIN, TICK_HZ_MAX),
      gate,
    ),
    check(
      'tick-p99',
      owner,
      'thời gian tick p99 cả cửa sổ đo (số tick > 25 ms / số tick)',
      w === null ? null : `${w.slow}/${w.ran}`,
      `p99 ≤ ${TICK_P99_MAX_MS} ms ⇔ số tick chậm ≤ floor(số tick / 100)`,
      w === null ? null : w.p99Ok,
      gate,
    ),
    check(
      'down-bots',
      owner,
      'B/s xuống mỗi bot, lớn nhất (bot đếm)',
      down,
      `≤ ${DOWN_MAX_BYTES_PER_SEC}`,
      down === null ? null : down <= DOWN_MAX_BYTES_PER_SEC,
      gate,
    ),
    check(
      'down-server',
      owner,
      'B/s xuống mỗi client-giây (server đếm)',
      w?.bytesSentPerClientPerSec ?? null,
      `≤ ${DOWN_MAX_BYTES_PER_SEC}`,
      w === null ? null : w.bytesSentPerClientPerSec <= DOWN_MAX_BYTES_PER_SEC,
      gate,
    ),
    check(
      'up-bots',
      owner,
      'B/s lên mỗi bot, lớn nhất (bot đếm, A-34)',
      up,
      `≤ ${UP_MAX_BYTES_PER_SEC}`,
      up === null ? null : up <= UP_MAX_BYTES_PER_SEC,
      gate,
    ),
    check(
      'up-server',
      owner,
      'B/s lên mỗi client-giây (server đếm, A-34)',
      w?.bytesRecvPerClientPerSec ?? null,
      `≤ ${UP_MAX_BYTES_PER_SEC}`,
      w === null ? null : w.bytesRecvPerClientPerSec <= UP_MAX_BYTES_PER_SEC,
      gate,
    ),
  ];
}

export function sessionChecks(
  b: BotsReport | null,
  o: ObserverReport | null,
  owner: Owner,
  needObserver: boolean,
): Check[] {
  // Đếm số BOT (một bot bị kick nhận cả `kicked` lẫn `disconnect`).
  const botsWith = (kinds: readonly Incident['kind'][]): number | null =>
    b === null ? null : new Set(b.incidents.filter((i) => kinds.includes(i.kind)).map((i) => i.bot)).size;
  const dropped = botsWith(['disconnect', 'kicked']);
  const connectErrors = botsWith(['connect_error']);
  const checks = [
    check('bots-dropped', owner, 'bot bị ngắt hoặc bị kick', dropped, '= 0', dropped === null ? null : dropped === 0),
    check(
      'bots-connect-errors',
      owner,
      'bot lỗi kết nối',
      connectErrors,
      '= 0',
      connectErrors === null ? null : connectErrors === 0,
    ),
  ];
  if (!needObserver) return checks;
  return [
    ...checks,
    check(
      'observer-connected',
      owner,
      'lần đọc trình quan sát không ở trạng thái active hoặc đọc lỗi (trang sập/đóng thì trượt)',
      o === null ? null : o.inactiveSamples + o.missedSamples,
      '= 0, trang không sập/đóng',
      o === null ? null : o.inactiveSamples + o.missedSamples === 0 && !o.lost,
    ),
    check(
      'renderer-gpu',
      owner,
      'trình dựng hình WebGL của trình quan sát',
      o?.renderer ?? null,
      'không phải dựng bằng CPU (A-353)',
      o === null ? null : !SOFTWARE_RENDERER.test(o.renderer),
    ),
  ];
}

export function observerChecks(
  o: ObserverReport | null,
  owner: Owner,
  threshold: number,
  count: number,
  durationSec: number,
): Check[] {
  const minSamples = durationSec - OBSERVER_MISSING_SAMPLES_MAX;
  const lastGap = o?.lastSampleBeforeEndMs ?? null;
  return [
    check(
      'observer-coverage',
      owner,
      'lần đọc trình quan sát giữ được; lần cuối cách lúc hết cửa sổ (ms)',
      o === null ? null : `${o.samples}; ${lastGap === null ? '—' : Math.round(lastGap)}`,
      `≥ ${minSamples}; ≤ ${OBSERVER_LAST_SAMPLE_MAX_MS}`,
      o === null ? null : o.samples >= minSamples && lastGap !== null && lastGap <= OBSERVER_LAST_SAMPLE_MAX_MS,
    ),
    check(
      'fps-windows',
      owner,
      'FPS mọi cửa sổ 1 s (min; p05, trung bình trong báo cáo)',
      o?.fps.min ?? null,
      `mọi cửa sổ ≥ ${threshold}`,
      o === null ? null : o.fps.pass && o.fps.threshold === threshold,
    ),
    check(
      'in-view',
      owner,
      'người chơi khác trong khung hình (trung vị)',
      o?.inView.p50 ?? null,
      `≥ ${count}`,
      o === null || o.inView.p50 === null ? null : o.inView.p50 >= count,
    ),
  ];
}

export function agreementChecks(a: AgreementReport | null): Check[] {
  const limit = `≤ ${AGREEMENT_MAX_REL_DIFF * 100} %`;
  const ok = (v: number | undefined): boolean | null => (v === undefined ? null : v <= AGREEMENT_MAX_REL_DIFF);
  const pct = (v: number | undefined): number | null => (v === undefined ? null : round3(v * 100));
  return [
    check(
      'agree-down',
      'P1-35',
      'chênh byte xuống server và bot, tổng (%)',
      pct(a?.down.relDiff),
      limit,
      ok(a?.down.relDiff),
    ),
    check('agree-up', 'P1-35', 'chênh byte lên server và bot, tổng (%)', pct(a?.up.relDiff), limit, ok(a?.up.relDiff)),
    check(
      'agree-down-per-bot',
      'P1-35',
      'chênh byte xuống lớn nhất của một bot (%)',
      pct(a?.perBotMaxRelDiff.down),
      limit,
      ok(a?.perBotMaxRelDiff.down),
    ),
    check(
      'agree-up-per-bot',
      'P1-35',
      'chênh byte lên lớn nhất của một bot (%)',
      pct(a?.perBotMaxRelDiff.up),
      limit,
      ok(a?.perBotMaxRelDiff.up),
    ),
  ];
}

export function infoChecks(s: ServerReport | null, b: BotsReport | null): Check[] {
  const w = s?.whole ?? null;
  const errors = b === null ? null : Object.values(b.socketErrors).reduce((x, y) => x + y, 0);
  const snapMin = b?.snapshotsPerSec.min ?? null;
  return [
    check(
      'info-overrun',
      'info',
      'tick > 50 ms (QA PERF-06)',
      w?.overrun ?? null,
      `= ${INFO_OVERRUN_MAX}`,
      w === null ? null : w.overrun <= INFO_OVERRUN_MAX,
    ),
    check(
      'info-input-queue-p95',
      'info',
      'độ sâu hàng đợi input p95 (QA PERF-08)',
      w?.inputQueueDepthP95 ?? null,
      `≤ ${INFO_INPUT_QUEUE_P95_MAX}`,
      w === null ? null : w.inputQueueDepthP95 <= INFO_INPUT_QUEUE_P95_MAX,
    ),
    check(
      'info-snapshots-per-sec',
      'info',
      'snapshot/s mỗi bot, nhỏ nhất',
      snapMin,
      `≥ ${INFO_SNAPSHOTS_PER_SEC_MIN}`,
      snapMin === null ? null : snapMin >= INFO_SNAPSHOTS_PER_SEC_MIN,
    ),
    check('info-socket-errors', 'info', 'event `error` bot nhận', errors, '= 0', errors === null ? null : errors === 0),
    check(
      'info-poll-failures',
      'info',
      'lần đọc metrics lỗi',
      s?.pollFailures ?? null,
      '= 0',
      s === null ? null : s.pollFailures === 0,
    ),
  ];
}
