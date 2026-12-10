// Lượt NT1-23 có hợp lệ không, tách khỏi các cổng mượt D-01: chỉ trang A nhận phím (Playwright), A đi suốt lượt, B đứng
// yên quan sát A. Cửa sổ trình duyệt hiện trên màn hình (chạy có đầu) có thể nhận bàn phím, chuột từ bên ngoài: B đi,
// qua cổng sang map khác, A mở ô chat hay cửa sổ nên đứng yên. Khi đó số đo không còn là "B nhìn A đi 2 phút" mà các
// cổng vẫn có thể đạt dù chỉ phủ một phần lượt đi, nên lượt như vậy được báo là không hợp lệ. Mỗi vấn đề ghi nguyên
// nhân: `outside` khi chỉ thao tác ngoài gây ra được (B di chuyển, đổi khu, ô nhập hoặc cửa sổ game mở), `maybe-game`
// khi có thể là lỗi game, mạng hay server (nối lại, B mất A, A không đi theo phím mà không thấy thao tác ngoài).
import type { PageProbe, WalkResult } from './random-walk';
import type { SmoothRecord } from './smooth-sampler';
import { windowDelta, type SmoothReading } from './smoothness';
import { uiEvidence, walkProgress, type UiEvidence, type WalkProgress } from './walk-progress';

/** Sai số vị trí: nhân vật đứng yên giữ nguyên toạ độ; một bước đi dù ngắn nhất cũng lệch nhiều pixel. */
const SAME_PX = 0.01;

export interface ValidityInput {
  mapId: string;
  /** eid của A (B thấy A mang eid này). */
  eidA: number;
  before: { a: SmoothReading; b: SmoothReading };
  after: { a: SmoothReading; b: SmoothReading };
  /** Mọi bản ghi bộ lấy mẫu của A và của B (cửa sổ mẫu nằm trong cửa sổ đo). */
  recordsA: readonly SmoothRecord[];
  recordsB: readonly SmoothRecord[];
  /** Bước đi của A: thao tác và lần đọc trang A trước mỗi thao tác, sau thao tác cuối. */
  walk: WalkResult;
  /** Lần đọc nhẹ trang B sau khi đóng cửa sổ đo (focus, hộp thoại). */
  probeB: PageProbe;
}

/** `outside`: chỉ thao tác từ bên ngoài gây ra được; `maybe-game`: có thể là lỗi game, mạng hoặc server. */
export type ProblemCause = 'outside' | 'maybe-game';

export interface ValidityProblem {
  cause: ProblemCause;
  text: string;
}

export interface RunValidity {
  valid: boolean;
  problems: ValidityProblem[];
  facts: {
    /** Lệch lớn nhất của `self.render` B so với bản ghi mẫu đầu tiên (mọi bản ghi, không chỉ cặp frame liên tiếp). */
    bSelfDisplacementPx: number | null;
    bSelfNullRecords: number;
    /** Lệch `self.server` / `self.render` của B giữa `before` và `after`. */
    bServerShiftPx: number;
    bRenderShiftPx: number;
    /** Số frame đo của B trong cửa sổ, số mẫu bước người khác, số frame bỏ vì server đặt thẳng người khác. */
    bFrames: number;
    bOthersSteps: number;
    bOthersTeleports: number;
    /** Số frame B không có A (xem `presenceShortfall`). */
    bShortfall: number;
    bRecords: number;
    bRecordsWithoutA: number;
    /** A có đi theo phím không (support/walk-progress.ts). */
    walkA: WalkProgress;
    /** Focus và hộp thoại của B sau khi đóng cửa sổ đo. */
    uiB: UiEvidence;
  };
}

type Pos = { x: number; y: number };
const dist = (a: Pos, b: Pos): number => Math.hypot(b.x - a.x, b.y - a.y);
const mapText = (m: SmoothReading['map']): string => (m === null ? 'không có' : m.instanceId);
const outside = (text: string): ValidityProblem => ({ cause: 'outside', text });
const maybeGame = (text: string): ValidityProblem => ({ cause: 'maybe-game', text });

/** A hoặc B ở nguyên khu `mapId` suốt cửa sổ, không nối lại, bộ đo không khởi động lại. */
function checkStayed(
  who: 'A' | 'B',
  mapId: string,
  before: SmoothReading,
  after: SmoothReading,
): { problems: ValidityProblem[]; leftMap: boolean } {
  const b = before.map;
  const a = after.map;
  const sameInstance =
    b !== null && a !== null && b.mapId === mapId && a.mapId === mapId && b.instanceId === a.instanceId;
  const reconnected = before.welcomes !== after.welcomes;
  const leftMap = !sameInstance || before.mapEnters !== after.mapEnters;
  const restarted = windowDelta(before, after).sameRun !== 1;
  const facts =
    `khu ${mapText(b)} → ${mapText(a)}, map:enter ${before.mapEnters} → ${after.mapEnters}, session:welcome ` +
    `${before.welcomes} → ${after.welcomes}, sinceMs của bộ đo ${before.smoothness.sinceMs} → ` +
    `${after.smoothness.sinceMs}`;
  const problems: ValidityProblem[] = [];
  if (reconnected) {
    problems.push(
      maybeGame(`${who} nối lại giữa lượt (${facts}): nguyên nhân có thể nằm trong game, mạng hoặc server`),
    );
  } else if (leftMap) {
    const why = who === 'B' ? 'B không nhận phím nào của test' : 'bước đi của test giữ A trong đoạn x, không tới cổng';
    problems.push(outside(`${who} rời ${mapId} giữa lượt (${facts}); ${why}: có thao tác từ bên ngoài`));
  } else if (restarted) {
    problems.push(maybeGame(`bộ đo D-01 của ${who} khởi động lại không rõ lý do (${facts})`));
  }
  return { problems, leftMap: leftMap && !reconnected };
}

/** Lệch lớn nhất của vị trí vẽ của chính mình so với bản ghi đầu tiên có `self`. */
function selfDisplacement(records: readonly SmoothRecord[]): { max: number | null; nulls: number } {
  let first: Pos | null = null;
  let max: number | null = null;
  let nulls = 0;
  for (const r of records) {
    if (r.s === null) {
      nulls += 1;
      continue;
    }
    const p = { x: r.s[0], y: r.s[1] };
    first ??= p;
    max = Math.max(max ?? 0, dist(first, p));
  }
  return { max, nulls };
}

/**
 * Số frame đo của B mà B không có A. Máy đo D-01 (smoothness-meter.ts) ghi, cho MỖI entity khác B đang giữ, đúng một
 * mẫu `stepPx.others` mỗi frame đo (frame trước cũng có entity đó), hoặc một `excluded.teleport` khi bước đó là chỗ
 * server đặt thẳng; frame đầu sau khi entity xuất hiện lại (`excluded.spawn`) và frame vắng entity không có mẫu. Lượt
 * hợp lệ không có gì làm B mất A (A không rời AOI hay map, B không nối lại), nên với A là entity khác duy nhất thì số mẫu
 * cộng số frame đặt thẳng bằng đúng số frame (một lượt sạch đã đo: 7 235 mẫu cho 7 235 frame). Dung sai thiếu hụt là
 * 0: thiếu dù 1 frame nghĩa là B đã không vẽ A ở frame đó; frame giật dài cũng không làm thiếu (bước lớn vẫn là mẫu,
 * hoặc là `excluded.teleport`, đã cộng vào). Thừa (entity khác trong tầm nhìn) không làm lượt không hợp lệ; danh tính
 * của A kiểm riêng bằng eid trong từng bản ghi mẫu của B.
 */
function presenceShortfall(before: SmoothReading, after: SmoothReading): Presence {
  const d = windowDelta(before, after);
  const frames = d.frames ?? 0;
  const steps = d['stepOthers.count'] ?? 0;
  const teleports = d['excluded.teleport'] ?? 0;
  return { frames, steps, teleports, shortfall: Math.max(0, frames - steps - teleports) };
}

interface Presence {
  frames: number;
  steps: number;
  teleports: number;
  shortfall: number;
}

/** Làm tròn 2 chữ số cho thông báo. */
const px = (v: number): number => Math.round(v * 100) / 100;

/** Ô nhập, cửa sổ game (chỉ thao tác ngoài mở được) và hộp thoại khác (trạng thái game) thấy trên trang `who`. */
function uiProblems(who: 'A' | 'B', ui: UiEvidence, when: string): ValidityProblem[] {
  const out: ValidityProblem[] = [];
  if (ui.editable > 0 || ui.gameWindow > 0) {
    out.push(
      outside(
        `${who} có focus ở ô nhập (${ui.editable} lần đọc) hoặc cửa sổ game đang mở (${ui.gameWindow} lần đọc) ` +
          `${when}; test không mở ô chat hay cửa sổ nào: có thao tác từ bên ngoài`,
      ),
    );
  }
  if (ui.otherDialog > 0) {
    out.push(
      maybeGame(
        `${who} có hộp thoại đang mở ${when} (${ui.otherDialog} lần đọc; ${ui.dialogIds.join(', ')}): trạng thái ` +
          `game (bị kick, mất kết nối…), nguyên nhân có thể nằm trong game`,
      ),
    );
  }
  return out;
}

/** A đi theo phím ở mọi thao tác có hướng mà trang A vẫn vẽ frame (support/walk-progress.ts). */
function walkProblems(w: WalkProgress): ValidityProblem[] {
  if (w.recordsA === 0) return [maybeGame('không có bản ghi mẫu nào của A: không kiểm được A có đi theo phím')];
  if (w.stuck === 0) return [];
  const first = w.firstStuck
    .map((s) => `#${s.index} ${s.dir} ${s.ms} ms ở x=${px(s.x)}, frame trải ${px(s.drawnSpanMs)} ms`)
    .join(', ');
  const text =
    `A không đi theo phím ở ${w.stuck}/${w.directional} thao tác có hướng dù trang A vẫn vẽ frame ` +
    `(đầu tiên: ${first})`;
  if (w.ui.editable > 0 || w.ui.gameWindow > 0) {
    return [outside(`${text}; ô nhập hoặc cửa sổ game của A đang mở (mục trên)`)];
  }
  return [
    maybeGame(
      `${text}; không lần đọc nào thấy ô nhập hay cửa sổ game mở: có thể thao tác ngoài đã mở rồi đóng ô chat hoặc ` +
        `cửa sổ giữa hai lần đọc, hoặc lỗi game (phím không tới nhân vật, cổng gameplay đóng)`,
    ),
  ];
}

/** Kiểm lượt NT1-23 hợp lệ: A, B ở nguyên khu, không nối lại, B không di chuyển, A đi theo phím, B thấy A suốt lượt. */
export function checkRunValidity(i: ValidityInput): RunValidity {
  const stayedA = checkStayed('A', i.mapId, i.before.a, i.after.a);
  const stayedB = checkStayed('B', i.mapId, i.before.b, i.after.b);
  const problems = [...stayedA.problems, ...stayedB.problems];
  const disp = selfDisplacement(i.recordsB);
  const serverShift = dist(i.before.b.self.server, i.after.b.self.server);
  const renderShift = dist(i.before.b.self.render, i.after.b.self.render);
  const bMoved = (disp.max ?? 0) > SAME_PX || serverShift > SAME_PX || renderShift > SAME_PX;
  const bFacts =
    `vị trí vẽ lệch tối đa ${disp.max === null ? 'không có mẫu' : `${px(disp.max)} px`} trên ${i.recordsB.length} ` +
    `bản ghi mẫu, ${disp.nulls} bản ghi mất self; giữa before và after server lệch ${px(serverShift)} px, vị trí ` +
    `vẽ lệch ${px(renderShift)} px`;
  if (bMoved) {
    problems.push(
      outside(`B đã di chuyển dù test không gửi phím nào vào B — có thao tác bàn phím/chuột từ bên ngoài (${bFacts})`),
    );
  } else if (disp.nulls > 0 || disp.max === null) {
    problems.push(maybeGame(`không kiểm được B đứng yên: B mất self hoặc không có bản ghi mẫu (${bFacts})`));
  }
  const walkA = walkProgress(i.walk, i.recordsA);
  const uiB = uiEvidence([i.probeB]);
  problems.push(...uiProblems('A', walkA.ui, `trong bước đi (${i.walk.steps.length + 1} lần đọc)`));
  problems.push(...uiProblems('B', uiB, 'sau khi đóng cửa sổ đo'));
  problems.push(...walkProblems(walkA));
  const presence = presenceShortfall(i.before.b, i.after.b);
  const withoutA = i.recordsB.filter((r) => !r.e.some((e) => e[0] === i.eidA)).length;
  if (presence.shortfall > 0 || withoutA > 0) {
    const lost =
      `B không thấy A (eid ${i.eidA}) suốt lượt đi: thiếu ${presence.shortfall} frame theo bộ đo (frame ` +
      `${presence.frames}, mẫu bước người khác ${presence.steps}, đặt thẳng ${presence.teleports}); ` +
      `${withoutA}/${i.recordsB.length} bản ghi mẫu của B không có A`;
    const explained = bMoved || stayedA.leftMap || stayedB.leftMap;
    problems.push(
      explained
        ? outside(`${lost}; hệ quả của việc B di chuyển hoặc đổi khu ở trên`)
        : maybeGame(
            `${lost}; không có thao tác ngoài nào giải thích: nguyên nhân có thể nằm trong game (AOI, despawn, ` +
              `kho entity của client)`,
          ),
    );
  }
  return {
    valid: problems.length === 0,
    problems,
    facts: {
      bSelfDisplacementPx: disp.max,
      bSelfNullRecords: disp.nulls,
      bServerShiftPx: serverShift,
      bRenderShiftPx: renderShift,
      bFrames: presence.frames,
      bOthersSteps: presence.steps,
      bOthersTeleports: presence.teleports,
      bShortfall: presence.shortfall,
      bRecords: i.recordsB.length,
      bRecordsWithoutA: withoutA,
      walkA,
      uiB,
    },
  };
}

/**
 * Thông báo lỗi khi lượt không hợp lệ, theo nguyên nhân: chỉ khi MỌI vấn đề đều do thao tác ngoài mới bảo chạy lại; có
 * vấn đề có thể do game thì nói rõ số đo không hợp lệ, cần điều tra trước khi chạy lại, rồi liệt kê từng vấn đề.
 */
export function invalidRunMessage(v: RunValidity): string {
  const game = v.problems.filter((p) => p.cause === 'maybe-game');
  const ext = v.problems.filter((p) => p.cause === 'outside');
  if (game.length === 0) {
    return (
      'NT1-23: lượt chạy không hợp lệ do thao tác từ bên ngoài vào cửa sổ trình duyệt (không phải lỗi mượt; chạy ' +
      'lại, không chạm bàn phím, chuột vào cửa sổ trình duyệt trong lúc đo): ' +
      ext.map((p) => p.text).join('; ')
    );
  }
  return (
    'NT1-23: số đo không hợp lệ, nguyên nhân có thể nằm trong game, mạng hoặc server (không chỉ do thao tác ngoài; ' +
    'điều tra trước khi chạy lại): ' +
    [...game.map((p) => `[có thể do game] ${p.text}`), ...ext.map((p) => `[thao tác ngoài] ${p.text}`)].join('; ')
  );
}
