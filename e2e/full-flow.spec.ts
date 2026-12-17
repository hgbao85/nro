// E2E toàn luồng của người chơi mới (P1-52, ROADMAP mục 3.1; QA BLD-05, T3; NT1-19 phần "map trong DB đổi"), chạy trên
// cả ba trình duyệt: đăng ký qua giao diện (modal điều khoản) → tạo nhân vật qua giao diện (Linh Tộc, nữ, ngoại hình
// không mặc định) → vào game ở spawn mặc định của `dawn_village` → giữ D: vị trí DO SERVER XÁC NHẬN (tuple self của
// `world:snapshot`, PROTOCOL.md mục 5.11) đổi đúng bằng số bước `stepPlayer` của input đã ack (support/motion.ts), khi
// dừng thì khung debug khớp snapshot server và dự đoán khớp server → đi hết `dawn_village` tới portal → `windy_meadow`
// (spawn `from_dawn_village`, không có `move:input` từ `map:enter` tới ack ok của `map:ready`, D-29), HUD đổi tên map,
// server vẫn nhận input ở map mới → `GET /api/characters` trả `mapId` mới (DB đổi). Suốt luồng client chỉ gửi ý định:
// mọi `move:input` là `[seq, buttons]`, chỉ có event `move:input`, `map:ready`, `time:ping` (WLD-09).
// Kiểm hành vi, không tag: thời gian vào game, đi bộ và qua cổng chỉ là số đo tham khảo (ngưỡng NT1-19 đo ở
// world-portal `@sla`). Nhân vật đi ngang vùng của spec khác (A-269); các spec đó lọc người chơi khác theo nhãn (A-347).
import type { APIRequestContext, Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import type { MapId } from '../packages/shared/src/map/map-registry';
import type { MapPortal, MapSpawn } from '../packages/shared/src/map/map-types';
import type { Appearance } from '../packages/shared/src/protocol/payloads';
import { expect, test } from './support/fixtures';
import {
  holdKey,
  installPageSocketOrder,
  payloadOf,
  playFromCharacterSelect,
  readDebug,
  recordSocketFrames,
  selfOf,
  waitStanding,
  type SocketFrame,
  type SocketFrameLog,
} from './support/game';
import { isRecord, readArray, readString } from './support/json';
import { attachJson } from './support/machine-load';
import { assertFlatGround, loadParsedMap } from './support/map-ground';
import { MAX_STEP_DX_ERROR_PX, measureGroundSpeed, selfSamples, waitServerStopped } from './support/motion';
import { createCharacterViaUi, registerViaUi } from './support/onboarding';
import { crossPortal, expectNoInputUntilReadyAck, transitionMsOf } from './support/portal';
import { sharedGame } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { characterName } from './support/unique';

const { BUTTONS_PHASE1_MASK, RUN_SPEED, TICK_SEC } = sharedGame;

const START_MAP: MapId = 'dawn_village';
const NEXT_MAP: MapId = 'windy_meadow';
const APPEARANCE: Appearance = { gender: 'FEMALE', hairStyle: 3, hairColor: 2, outfitColor: 2 };
const ALLOWED_C2S = ['move:input', 'map:ready', 'time:ping'];
/** Giữ D bao lâu cho mỗi phép thử "server xác nhận vị trí đổi". */
const HOLD_MS = 1_500;
/** Ít nhất 5 bước chạy (55 px) được server áp dụng trong lần giữ D: máy quá tải bỏ bớt input theo D-35. */
const MIN_STEPS = 5;
/** Đi bộ hết `dawn_village` (≈ 3376 px, ≈ 15 s ở 220 px/s) trên máy bị bỏ đói CPU. Giới hạn chống treo. */
const TRAVEL_TIMEOUT_MS = 120_000;

function spawnOf(mapId: MapId, spawn: string): MapSpawn {
  const found = loadParsedMap(mapId).spawns.find((s) => s.name === spawn);
  if (found === undefined) throw new Error(`${mapId} không có spawn ${spawn}`);
  return found;
}

function portalTo(mapId: MapId, target: MapId): MapPortal {
  const found = loadParsedMap(mapId).portals.find((p) => p.targetMap === target);
  if (found === undefined) throw new Error(`${mapId} không có portal tới ${target}`);
  return found;
}

/** `mapId` của các nhân vật trong `GET /api/characters` (Bearer), theo thứ tự tạo. */
async function characterMapIds(request: APIRequestContext, token: string): Promise<string[]> {
  const res = await request.get('/api/characters', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status(), 'GET /api/characters').toBe(200);
  return readArray((await res.json()) as unknown, 'characters').map((c) => readString(c, 'mapId'));
}

/**
 * Giữ D `HOLD_MS` rồi đọc snapshot server tới khi nhân vật đã chạy rồi dừng; đòi tốc độ theo từng tick đúng số bước
 * nguyên, ackSeq không giảm và x server tăng ít nhất `MIN_STEPS` bước so với `x0`. Trả số đo để đính kèm báo cáo.
 */
async function runRightOnServer(page: Page, frames: SocketFrameLog, x0: number) {
  const from = frames.frames.length;
  await holdKey(page, 'KeyD', HOLD_MS);
  const samples = await waitServerStopped(frames, from, RUN_SPEED, WAIT.travelMs);
  const run = measureGroundSpeed(samples, RUN_SPEED);
  expect(run, 'không có cặp snapshot liên tiếp nào đang chạy').not.toBeNull();
  expect(run?.irregular, 'Δx mỗi tick phải là số bước stepPlayer nguyên').toBe(0);
  expect(run?.maxStepError ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
  const acks = samples.map((s) => s.ackSeq);
  expect(acks.every((a, i) => i === 0 || a >= (acks[i - 1] ?? a))).toBe(true);
  expect(acks.at(-1) ?? 0).toBeGreaterThan(acks[0] ?? 0);
  const last = samples.at(-1);
  if (last === undefined) throw new Error('không có snapshot nào');
  expect(last.x - x0).toBeGreaterThanOrEqual(MIN_STEPS * RUN_SPEED * TICK_SEC - MAX_STEP_DX_ERROR_PX);
  return { x0, x1: last.x, samples: samples.length, run };
}

/** Khi đã dừng: `__DW_DEBUG__.self.server` bằng tuple self của snapshot cuối đã nhận, dự đoán bằng server. */
async function expectSettledOnServer(page: Page, frames: SocketFrameLog): Promise<void> {
  await expect
    .poll(
      async () => {
        const self = selfOf(await readDebug(page));
        const last = selfSamples(frames).at(-1);
        return (
          last !== undefined &&
          Math.abs(self.server.x - last.x) < 0.01 &&
          Math.abs(self.server.y - last.y) < 0.01 &&
          Math.abs(self.predicted.x - self.server.x) < 0.01 &&
          Math.abs(self.predicted.y - self.server.y) < 0.01
        );
      },
      { timeout: WAIT.stateMs, message: 'khung debug khớp snapshot server cuối, dự đoán khớp server' },
    )
    .toBe(true);
}

/** `move:input` hợp lệ theo PROTOCOL.md mục 7.1: đúng một tham số `[seq, buttons]`, số nguyên, không toạ độ. */
function isIntentInput(frame: SocketFrame): boolean {
  if (frame.args.length !== 1) return false;
  const tuple = frame.args[0];
  if (!Array.isArray(tuple) || tuple.length !== 2) return false;
  const [seq, buttons] = tuple as unknown[];
  return (
    Number.isInteger(seq) &&
    Number.isInteger(buttons) &&
    (seq as number) >= 1 &&
    (buttons as number) >= 0 &&
    (buttons as number) <= BUTTONS_PHASE1_MASK
  );
}

test('đăng ký → tạo nhân vật → vào game → vị trí server đổi → qua portal → DB lưu map mới', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(480_000);
  const start = spawnOf(START_MAP, 'default');
  const portal = portalTo(START_MAP, NEXT_MAP);
  const arrival = spawnOf(NEXT_MAP, portal.targetSpawn);
  // Đường đi thẳng từ spawn tới portal và đoạn đầu map mới là nền phẳng đi được (không hố, không tường).
  assertFlatGround(START_MAP, start.x, portal.x, start.y);
  assertFlatGround(NEXT_MAP, arrival.x, arrival.x + 600, arrival.y);

  await installPageSocketOrder(page);
  const frames = recordSocketFrames(page);

  // 1–2. Đăng ký rồi tạo nhân vật qua giao diện; server đặt nhân vật mới ở map khởi đầu.
  const { accessToken } = await registerViaUi(page, request);
  const label = characterName('Flw');
  const created = await createCharacterViaUi(page, { race: 'spirit', appearance: APPEARANCE, label });
  expect(created.mapId).toBe(START_MAP);

  // 3. Vào game: map:enter đầu tiên là lần đăng nhập, ở spawn mặc định đọc từ file map (không chép số).
  const enterMs = await playFromCharacterSelect(page);
  const login = await frames.waitForReceived('map:enter');
  expect(payloadOf(login)).toMatchObject({
    mapId: START_MAP,
    reason: 'login',
    spawn: { x: start.x, y: start.y, facing: start.facing },
  });
  const mapName = page.getByTestId(TID.hudMapName);
  await expect(mapName).toHaveAttribute('data-map-id', START_MAP);
  const s0 = await waitStanding(page);
  expect(Math.abs(s0.server.x - start.x)).toBeLessThan(0.01);
  expect(Math.abs(s0.server.y - start.y)).toBeLessThan(0.01);

  // 4. Di chuyển: vị trí do server xác nhận đổi đúng theo input đã ack, rồi client và server khớp nhau khi dừng.
  const firstRun = await runRightOnServer(page, frames, s0.server.x);
  await expectSettledOnServer(page, frames);

  // 5. Đi hết dawn_village tới portal; server tự phát hiện portal và chuyển map.
  const before = await readDebug(page);
  const portalFrom = frames.frames.length;
  const walkStart = Date.now();
  const arrived = await crossPortal(page, 'KeyD', NEXT_MAP, TRAVEL_TIMEOUT_MS);
  const walkMs = Date.now() - walkStart;
  expect(arrived.transition.count).toBe(before.transition.count + 1);
  const enter = await frames.waitForReceived('map:enter', (f) => payloadOf(f).reason === 'portal', {
    fromIndex: portalFrom,
  });
  expect(payloadOf(enter)).toMatchObject({
    mapId: NEXT_MAP,
    spawn: { x: arrival.x, y: arrival.y, facing: arrival.facing },
  });
  // Snapshot server trước map:enter cho thấy nhân vật đã thật sự đi tới sát portal (không phải dịch chuyển).
  const walked = selfSamples(frames, portalFrom).filter((s) => s.index < enter.index);
  expect(Math.max(...walked.map((s) => s.x))).toBeGreaterThan(portal.x - RUN_SPEED);
  await expectNoInputUntilReadyAck(page);
  await expect(mapName).toHaveAttribute('data-map-id', NEXT_MAP);
  await expect(mapName).toHaveText(vi.maps.windy_meadow);

  // 6. Server vẫn nhận input ở map mới.
  const s1 = await waitStanding(page);
  const secondRun = await runRightOnServer(page, frames, s1.server.x);
  expect((await readDebug(page)).map?.mapId).toBe(NEXT_MAP);

  // 7. DB đổi map (NT1-19): đọc lại qua REST bằng access token của lần đăng ký.
  await expect
    .poll(async () => (await characterMapIds(request, accessToken))[0], { timeout: WAIT.stateMs })
    .toBe(NEXT_MAP);

  // 8. Client chỉ gửi ý định suốt luồng (WLD-09); không bị kick, không lỗi socket ngoài RATE_LIMITED của input.
  const sentEvents = new Set(frames.frames.filter((f) => f.dir === 'sent' && f.type === 'event').map((f) => f.event));
  expect([...sentEvents].filter((e) => e === null || !ALLOWED_C2S.includes(e))).toEqual([]);
  const inputs = frames.sent('move:input');
  expect(inputs.length).toBeGreaterThan(0);
  expect(inputs.filter((f) => !isIntentInput(f)).slice(0, 5)).toEqual([]);
  expect(frames.received('kicked')).toEqual([]);
  // `error` RATE_LIMITED của `move:input`: input tới server thành đợt khi máy quá tải (D-35, A-349), chỉ ghi chú thích.
  const isInputRate = (f: SocketFrame) =>
    isRecord(f.args[0]) && f.args[0].code === 'RATE_LIMITED' && f.args[0].event === 'move:input';
  const inputRate = frames.received('error').filter(isInputRate).length;
  if (inputRate > 0) testInfo.annotations.push({ type: 'input-rate-limited', description: `${inputRate} lần` });
  expect(frames.received('error').filter((f) => !isInputRate(f))).toEqual([]);

  await attachJson(testInfo, 'full-flow', {
    enterMs,
    walkMs,
    transitionMs: transitionMsOf(arrived),
    transition: arrived.transition,
    firstRun,
    secondRun,
    inputs: inputs.length,
    note: 'Số đo tham khảo, không có ngưỡng (NT1-19 đo ở world-portal @sla).',
  });
});
