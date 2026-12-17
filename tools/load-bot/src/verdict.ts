// Phán định của lượt tải (P1-53): từ số đo đã tổng hợp → danh sách kiểm (cổng hoặc tham khảo, `checks.ts`) và trạng
// thái từng tiêu chí NT1-38, NT1-37, P1-35. Hàm thuần, không I/O. Mã thoát: 0 khi không tiêu chí nào trượt, 1 khi có
// tiêu chí trượt (thiếu số đo, ví dụ `--observer none`, chỉ làm tiêu chí "incomplete", không trượt).
import { DEFAULT_MAP_ID } from '@dw/shared';
import { agreementChecks, infoChecks, observerChecks, serverChecks, sessionChecks } from './checks';
import type { LoadArgs } from './cli-args';
import type {
  AgreementReport,
  BotsReport,
  Check,
  Criterion,
  CriterionId,
  ObserverReport,
  ServerReport,
  Verdict,
} from './report';
import { FPS_MIN_DESKTOP, FPS_MIN_MOBILE } from './thresholds';

export const NT1_38_COMMAND = 'pnpm bots --count 20 --map dawn_village --duration 300 --spread 600';
export const NT1_37_COMMAND = 'pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile';

export const EXIT_PASS = 0;
export const EXIT_FAIL = 1;
export const EXIT_SETUP = 2;
export const EXIT_INTERRUPTED = 130;

export interface VerdictInput {
  args: LoadArgs;
  server: ServerReport | null;
  bots: BotsReport | null;
  agreement: AgreementReport | null;
  observer: ObserverReport | null;
}

export function matchesNt138(a: LoadArgs): boolean {
  return (
    a.count === 20 &&
    a.map === DEFAULT_MAP_ID &&
    a.durationSec === 300 &&
    a.spreadPx === 600 &&
    a.observer === 'desktop'
  );
}

export function matchesNt137(a: LoadArgs): boolean {
  return (
    a.count === 30 &&
    a.map === DEFAULT_MAP_ID &&
    a.durationSec === 300 &&
    a.spreadPx === 600 &&
    a.observer === 'mobile' &&
    a.cpuThrottle === 4
  );
}

function criterionOf(
  id: CriterionId,
  checks: Check[],
  applicable: boolean,
  command: string,
  matches: boolean,
): Criterion {
  const own = checks.filter((c) => c.criterion === id);
  const gates = own.filter((c) => c.gate);
  let status: Criterion['status'] = 'pass';
  if (!applicable) status = 'not-applicable';
  else if (gates.some((c) => c.pass === false)) status = 'fail';
  else if (gates.some((c) => c.pass === null)) status = 'incomplete';
  return { status, acceptanceCommand: command, matchesAcceptanceCommand: matches, checks: own.map((c) => c.id) };
}

export function decideVerdict(input: VerdictInput): Verdict {
  const { args, server, bots, agreement, observer } = input;
  const mobile = args.observer === 'mobile';
  const owner: CriterionId = mobile ? 'NT1-37' : 'NT1-38';
  const threshold = mobile ? FPS_MIN_MOBILE : FPS_MIN_DESKTOP;
  const checks = [
    // NT1-37: số đo server chỉ tham khảo (quyết định cho M5); NT1-38: là cổng (D-05).
    ...serverChecks(server, bots, owner, !mobile, args.pollMs),
    ...sessionChecks(bots, observer, owner, args.observer !== 'none'),
    ...observerChecks(observer, owner, threshold, args.count, args.durationSec),
    ...agreementChecks(agreement),
    ...infoChecks(server, bots),
  ];
  const criteria = {
    'NT1-38': criterionOf('NT1-38', checks, !mobile, NT1_38_COMMAND, matchesNt138(args)),
    'NT1-37': criterionOf('NT1-37', checks, mobile, NT1_37_COMMAND, matchesNt137(args)),
    'P1-35': criterionOf('P1-35', checks, true, NT1_38_COMMAND, matchesNt138(args) || matchesNt137(args)),
  };
  const pass = Object.values(criteria).every((c) => c.status !== 'fail');
  return { pass, exitCode: pass ? EXIT_PASS : EXIT_FAIL, criteria, checks };
}
