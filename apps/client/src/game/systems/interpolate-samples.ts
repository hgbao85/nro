// Vị trí một entity khác tại `renderTick` từ các mẫu server (PROTOCOL.md mục 7.5, A-305). Hàm thuần, không cấp phát:
// ghi kết quả vào `out`. Quy tắc theo thứ tự:
// 1. renderTick không hữu hạn → mẫu cuối, `hold`.
// 2. renderTick trước mẫu đầu → mẫu đầu, `hold`.
// 3. Có cặp s0.tick ≤ R < s1.tick: hai mẫu lệch > 96 px → s0, `hold` (không nội suy qua chỗ đặt thẳng); còn lại nội
//    suy tuyến tính x, y; anim, flags theo s0; `interp`.
// 4. R ≥ mẫu cuối và (R ≤ tick snapshot mới nhất, hoặc mẫu cuối cũ hơn snapshot đó, hoặc mẫu cuối trùng vị trí mẫu
//    trước — keyframe của entity đứng yên) → mẫu cuối, `hold` (vắng = không đổi; entity đứng yên không bị ngoại suy).
// 5. Còn lại (bộ đệm cạn, entity đổi trong snapshot mới nhất): ngoại suy theo vận tốc 2 mẫu cuối (cách nhau ≤ 2 tick,
//    lệch ≤ 96 px) tối đa 2 tick rồi đứng yên; không đủ điều kiện thì mẫu cuối. Chế độ `extrap`.
import { INTERP_EXTRAPOLATE_MAX_TICKS, INTERP_TELEPORT_PX } from '../game-constants';
import type { RemoteSample } from '../entities/remote-entity-store';

export type InterpMode = 'interp' | 'hold' | 'extrap';

export interface SamplePoint {
  x: number;
  y: number;
  anim: number;
  flags: number;
  mode: InterpMode;
}

function put(out: SamplePoint, s: RemoteSample, mode: InterpMode): SamplePoint {
  out.x = s.x;
  out.y = s.y;
  out.anim = s.anim;
  out.flags = s.flags;
  out.mode = mode;
  return out;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Điểm vẽ của một frame: tick vẽ (`drawnSampleTick`) và vị trí `sampleAt` (chưa cộng offset làm mượt). */
export interface DrawnPoint extends Point {
  readonly tick: number;
}

function farApart(a: Point, b: Point): boolean {
  return Math.hypot(b.x - a.x, b.y - a.y) > INTERP_TELEPORT_PX;
}

/** Vị trí của entity tại `renderTick` (PROTOCOL §7.5). Ghi vào `out`, không cấp phát. `samples` không rỗng, cũ → mới. */
export function sampleAt(
  samples: readonly RemoteSample[],
  renderTick: number,
  latestSnapshotTick: number,
  out: SamplePoint,
): SamplePoint {
  const n = samples.length;
  const last = samples[n - 1];
  const first = samples[0];
  if (last === undefined || first === undefined) return out; // hợp đồng: không rỗng
  const r = renderTick;
  if (!Number.isFinite(r)) return put(out, last, 'hold'); // (1)
  if (r < first.tick) return put(out, first, 'hold'); // (2)
  for (let i = n - 2; i >= 0; i--) {
    const s0 = samples[i];
    const s1 = samples[i + 1];
    if (s0 === undefined || s1 === undefined) break;
    if (r >= s1.tick) break; // các cặp cũ hơn đều kết thúc trước R
    if (r < s0.tick) continue;
    if (farApart(s0, s1)) return put(out, s0, 'hold'); // (3) đặt thẳng: không nội suy
    const alpha = (r - s0.tick) / (s1.tick - s0.tick);
    put(out, s0, 'interp');
    out.x = s0.x + (s1.x - s0.x) * alpha;
    out.y = s0.y + (s1.y - s0.y) * alpha;
    return out;
  }
  const prev = samples[n - 2];
  const resting = prev !== undefined && prev.x === last.x && prev.y === last.y;
  if (r <= latestSnapshotTick || last.tick < latestSnapshotTick || resting) return put(out, last, 'hold'); // (4)
  put(out, last, 'extrap'); // (5)
  if (prev === undefined) return out;
  const dt = last.tick - prev.tick;
  if (dt <= 0 || dt > INTERP_EXTRAPOLATE_MAX_TICKS || farApart(prev, last)) return out;
  const ahead = Math.min(r - last.tick, INTERP_EXTRAPOLATE_MAX_TICKS);
  out.x = last.x + ((last.x - prev.x) / dt) * ahead;
  out.y = last.y + ((last.y - prev.y) / dt) * ahead;
  return out;
}

/**
 * Tick mà vị trí vẽ đang dựa vào: `renderTick` kẹp trong [mẫu đầu, mẫu mới nhất] (trước mẫu đầu thì vẽ mẫu đầu; sau
 * mẫu mới nhất thì đứng ở đó hoặc ngoại suy từ nó). NaN khi `renderTick` không hữu hạn.
 */
export function drawnSampleTick(samples: readonly RemoteSample[], renderTick: number): number {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!Number.isFinite(renderTick) || first === undefined || last === undefined) return Number.NaN;
  return Math.max(first.tick, Math.min(renderTick, last.tick));
}

/**
 * Giữa frame trước (`prev`) và frame này (tick vẽ `tick`) vị trí vẽ có đi qua một cặp mẫu server liên tiếp lệch
 * > 96 px (server đặt thẳng) không. Có → bước lớn giữa hai frame là gián đoạn do server; không → do client (frame giật,
 * đồng hồ nhảy), D-01 (b) vẫn tính (A-304, A-305). Tick không hữu hạn → không xác định được, coi là do server. Tick vẽ
 * của frame trước cũ hơn mẫu đầu của bộ đệm (frame trễ đủ lâu để các mẫu ở giữa bị đẩy khỏi vòng 20 mẫu) → điểm vẽ của
 * frame trước đứng thay cho các mẫu đã mất: lệch > 96 px so với mẫu đầu thì coi là do server.
 */
export function crossesServerJump(samples: readonly RemoteSample[], prev: DrawnPoint, tick: number): boolean {
  if (!Number.isFinite(prev.tick) || !Number.isFinite(tick)) return true;
  const lo = Math.min(prev.tick, tick);
  const hi = Math.max(prev.tick, tick);
  const first = samples[0];
  if (first !== undefined && lo < first.tick && farApart(prev, first)) return true;
  for (let i = 1; i < samples.length; i++) {
    const s0 = samples[i - 1];
    const s1 = samples[i];
    if (s0 !== undefined && s1 !== undefined && s1.tick > lo && s1.tick <= hi && farApart(s0, s1)) return true;
  }
  return false;
}
