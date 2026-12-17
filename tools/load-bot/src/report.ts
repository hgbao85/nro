// Hợp đồng file JSON kết quả của `pnpm bots` (`dw-load-report/1`, P1-53): một zod schema là nguồn duy nhất của kiểu
// báo cáo; file được kiểm bằng schema này trước khi ghi. Không trường nào chứa mật khẩu hay token.
import { z } from 'zod';
import { OBSERVER_MODES } from './cli-args';

export const REPORT_SCHEMA_ID = 'dw-load-report/1';

const int = (): z.ZodNumber => z.number().int().min(0);
const num = (): z.ZodNumber => z.number().finite();
const nullableNum = (): z.ZodNullable<z.ZodNumber> => num().nullable();

export const SummarySchema = z
  .object({
    count: int(),
    min: nullableNum(),
    p05: nullableNum(),
    p50: nullableNum(),
    p95: nullableNum(),
    max: nullableNum(),
    mean: nullableNum(),
  })
  .strict();

export const ArgsSchema = z
  .object({
    count: int(),
    map: z.string(),
    durationSec: int(),
    spreadPx: int(),
    seed: int(),
    warmupSec: int(),
    rampMs: int(),
    pollMs: int(),
    chatEverySec: int(),
    observer: z.enum(OBSERVER_MODES),
    cpuThrottle: int(),
    server: z.string().nullable(),
    client: z.string().nullable(),
    out: z.string().nullable(),
    headed: z.boolean(),
  })
  .strict();

export const ServerWindowSchema = z
  .object({
    windowMs: num(),
    tickHz: num(),
    ran: int(),
    skipped: int(),
    slow: int(),
    overrun: int(),
    /** Luật p99 chính xác: slow ≤ floor(ran / 100). */
    p99Ok: z.boolean(),
    bytesSentPerClientPerSec: num(),
    bytesRecvPerClientPerSec: num(),
    inputQueueDepthP95: int(),
    inputQueueDropped: int(),
    snapshotsSkipped: int(),
  })
  .strict();

export const ServerSchema = z
  .object({
    samples: int(),
    pollFailures: int(),
    windows: z.array(ServerWindowSchema),
    whole: ServerWindowSchema.nullable(),
    tickHzWindows: SummarySchema,
    /** p99 của 200 tick gần nhất theo từng lần đọc endpoint (tham khảo). */
    tickMsP99Endpoint: SummarySchema,
    cpuPercentOfOneCore: nullableNum(),
    rssMaxBytes: int().nullable(),
    heapUsedMaxBytes: int().nullable(),
    socketsMax: int(),
    entitiesByRoom: z.record(z.string(), int()),
  })
  .strict();

export const IncidentSchema = z
  .object({
    bot: z.string(),
    kind: z.enum(['disconnect', 'kicked', 'connect_error', 'error', 'ack_error']),
    detail: z.string(),
    atMs: num(),
    phase: z.string(),
  })
  .strict();

const ByteDirSchema = z.object({ down: int(), up: int() }).strict();

export const BotResultSchema = z
  .object({
    index: int(),
    username: z.string(),
    eid: int().nullable(),
    bot: ByteDirSchema,
    server: ByteDirSchema.nullable(),
    relDiff: z.object({ down: num(), up: num() }).strict().nullable(),
    downPerSec: num(),
    upPerSec: num(),
    downPerSecMax1s: num(),
    upPerSecMax1s: num(),
    snapshotsPerSec: num(),
    movingFraction: num(),
    chat: z.object({ sent: int(), ok: int(), rejected: int() }).strict(),
  })
  .strict();

export const BotsSchema = z
  .object({
    count: int(),
    entered: int(),
    perBot: z.array(BotResultSchema),
    downPerSec: SummarySchema,
    upPerSec: SummarySchema,
    snapshotsPerSec: SummarySchema,
    incidents: z.array(IncidentSchema),
    socketErrors: z.record(z.string(), int()),
  })
  .strict();

const AgreementDirSchema = z.object({ server: int(), bots: int(), relDiff: num() }).strict();

export const AgreementSchema = z
  .object({
    botsMatched: int(),
    down: AgreementDirSchema,
    up: AgreementDirSchema,
    perBotMaxRelDiff: z.object({ down: num(), up: num() }).strict(),
  })
  .strict();

export const FpsReportSchema = SummarySchema.extend({
  threshold: num(),
  below: int(),
  resets: int(),
  gaps: int(),
  pass: z.boolean(),
}).strict();

export const ObserverSchema = z
  .object({
    profile: z.enum(['desktop', 'mobile']),
    channel: z.string(),
    headless: z.boolean(),
    viewport: z.object({ width: int(), height: int() }).strict(),
    deviceScaleFactor: num(),
    isMobile: z.boolean(),
    hasTouch: z.boolean(),
    cpuThrottle: int(),
    renderer: z.string(),
    username: z.string(),
    characterName: z.string(),
    eid: int().nullable(),
    instanceId: z.string().nullable(),
    samples: int(),
    /** Lần đọc trong cửa sổ đo trả null (trang sập hoặc đã đóng, rời màn Game, mẫu sai dạng): giây không quan sát được. */
    missedSamples: int(),
    /** Trang quan sát sập hoặc bị đóng giữa chừng. */
    lost: z.boolean(),
    /** Độ dài cửa sổ đo phía trình quan sát và khoảng từ lần đọc được giữ cuối cùng tới hết cửa sổ (ms). */
    windowMs: nullableNum(),
    lastSampleBeforeEndMs: nullableNum(),
    inactiveSamples: int(),
    fps: FpsReportSchema,
    /** `__DW_DEBUG__.fps` (bộ đếm 1 s của client) theo từng lần đọc, đối chiếu. */
    clientFps: SummarySchema,
    inView: SummarySchema,
    heapBytes: z
      .object({ start: nullableNum(), end: nullableNum(), max: nullableNum(), slopeMbPerMin: nullableNum() })
      .strict(),
    serverBytes: ByteDirSchema.nullable(),
    /** Nguyên văn `__DW_DEBUG__.smoothness` cuối lượt (D-01, gồm phần `extras` chỉ để báo cáo). */
    smoothness: z.unknown(),
    smoothnessSummary: z
      .object({ driftOthersMaxPx: nullableNum(), driftOthersP95Px: nullableNum(), fpsMin: nullableNum() })
      .strict()
      .nullable(),
  })
  .strict();

export const MachineSchema = z
  .object({
    cpuCount: int(),
    cpuModel: z.string(),
    totalMemMb: int(),
    busyPercent: SummarySchema,
    freeMemMbMin: int().nullable(),
  })
  .strict();

export const EnvironmentSchema = z
  .object({
    os: z.string(),
    node: z.string(),
    gitHead: z.string().nullable(),
    serverUrl: z.string(),
    clientUrl: z.string(),
    serverVersion: z.string().nullable(),
    startedAt: z.string(),
    endedAt: z.string(),
  })
  .strict();

export const PhaseSchema = z.object({ name: z.string(), startMs: num(), durationMs: num() }).strict();

export const CRITERIA = ['NT1-38', 'NT1-37', 'P1-35'] as const;
export type CriterionId = (typeof CRITERIA)[number];

export const CheckSchema = z
  .object({
    id: z.string(),
    criterion: z.enum([...CRITERIA, 'info']),
    label: z.string(),
    value: z.union([num(), z.string()]).nullable(),
    limit: z.string(),
    pass: z.boolean().nullable(),
    /** true: tính vào kết quả của tiêu chí; false: chỉ tham khảo. */
    gate: z.boolean(),
  })
  .strict();

export const CriterionSchema = z
  .object({
    status: z.enum(['pass', 'fail', 'incomplete', 'not-applicable']),
    acceptanceCommand: z.string(),
    matchesAcceptanceCommand: z.boolean(),
    checks: z.array(z.string()),
  })
  .strict();

export const VerdictSchema = z
  .object({
    pass: z.boolean(),
    exitCode: int(),
    criteria: z.object({ 'NT1-38': CriterionSchema, 'NT1-37': CriterionSchema, 'P1-35': CriterionSchema }).strict(),
    checks: z.array(CheckSchema),
  })
  .strict();

export const AbortedSchema = z.object({ phase: z.string(), reason: z.string(), exitCode: int() }).strict();

export const LoadReportSchema = z
  .object({
    schema: z.literal(REPORT_SCHEMA_ID),
    tool: z.object({ package: z.string(), version: z.string() }).strict(),
    args: ArgsSchema,
    band: z
      .object({ mapId: z.string(), center: num(), min: num(), max: num(), clamped: z.boolean() })
      .strict()
      .nullable(),
    environment: EnvironmentSchema,
    phases: z.array(PhaseSchema),
    server: ServerSchema.nullable(),
    bots: BotsSchema.nullable(),
    agreement: AgreementSchema.nullable(),
    observer: ObserverSchema.nullable(),
    machine: MachineSchema,
    verdict: VerdictSchema.nullable(),
    aborted: AbortedSchema.nullable(),
  })
  .strict();

export type Summary = z.infer<typeof SummarySchema>;
export type ServerWindowReport = z.infer<typeof ServerWindowSchema>;
export type ServerReport = z.infer<typeof ServerSchema>;
export type Incident = z.infer<typeof IncidentSchema>;
export type BotResult = z.infer<typeof BotResultSchema>;
export type BotsReport = z.infer<typeof BotsSchema>;
export type AgreementReport = z.infer<typeof AgreementSchema>;
export type ObserverReport = z.infer<typeof ObserverSchema>;
export type MachineReport = z.infer<typeof MachineSchema>;
export type EnvironmentReport = z.infer<typeof EnvironmentSchema>;
export type PhaseReport = z.infer<typeof PhaseSchema>;
export type Check = z.infer<typeof CheckSchema>;
export type Criterion = z.infer<typeof CriterionSchema>;
export type Verdict = z.infer<typeof VerdictSchema>;
export type LoadReport = z.infer<typeof LoadReportSchema>;
