// E2E khung chat (P1-45; NT1-32, NT1-35; D-11; PROTOCOL.md mục 5.5, 11.4; A-307, A-308), chạy trên cả ba trình duyệt:
// - NT1-35 / CHAT-08: Enter mở ô chat, gõ `aaddd   ` (chữ a/d không điều khiển nhân vật), Enter gửi và trả điều khiển,
//   Esc thu gọn; trong lúc gõ `self.predicted.x` đứng yên và mọi `move:input` gửi đi có buttons = 0; D di chuyển lại.
// - NT1-32: A (localhost) ↔ B (127.0.0.1) thấy tin của nhau, tin của mình đúng một lần, tên người gửi do server gắn;
//   `<img src=x onerror=alert(1)>` và `<b>x</b>` hiện nguyên văn (không có thẻ img/b trong `chat-log`, không có hộp
//   thoại); C vào sau thấy 0 dòng cũ của A/B (D-11 không lưu lịch sử): A gửi một tin mốc sau khi C vào, C thấy tin mốc
//   thì mọi tin cũ (nếu có) đã phải tới trước nó.
// - Hạn mức: 6 tin gửi liền NGAY TRONG TRANG (QA-P1-12, support/chat.ts); nếu cả loạt nằm trong cửa sổ 10 s (đo bằng
//   đồng hồ trang) thì tin thứ 6 bị chặn ở client (`chat-notice[data-code=RATE_LIMITED]` có đếm ngược), đúng 5 frame
//   `chat:send`; sau `data-until` + 500 ms gửi được. Loạt không nằm gọn trong cửa sổ (máy quá chậm) là điều kiện trước
//   chưa đạt: chờ cửa sổ trôi qua rồi làm lại, không tính đạt/không đạt.
// - Qua cổng: Enter trong lúc đang tải map giữ nguyên chữ và báo `OFFLINE`; không có frame `chat:send` nào từ `map:enter`
//   tới ack `map:ready`; vào map mới rồi Enter gửi được.
// Kênh bản đồ phát cho cả khu: mọi phép đếm lọc `data-channel="map"` và nhãn người gửi của spec (A-347). Vùng đặt:
// `windy_meadow` x 2550–2850 (nền phẳng), test qua cổng ở x 150 cạnh cổng trái.
import { vi } from '../apps/client/src/i18n/vi';
import {
  armChatOnNextMapEnter,
  armedPortalChatResult,
  chatBurstInPage,
  expandChat,
  fromPrefix,
  mapLinesFrom,
  mapTextsFrom,
  openChatWithEnter,
  sendChatWithKeys,
} from './support/chat';
import { disconnectPlacementClient } from './support/db';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  installPageSocketOrder,
  labelOf,
  payloadOf,
  readDebug,
  readPageSocketOrder,
  recordSocketFrames,
  selfOf,
  waitStanding,
  type SocketFrame,
} from './support/game';
import { attachJson } from './support/machine-load';
import { sharedChatText, sharedNet } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { lastReadyAck, openSameOrigin, openSecondOrigin, waitForPartner } from './support/two-players';

const { chatLength, normalizeChatText } = sharedChatText;
const { CHAT_RATE_COUNT, CHAT_RATE_WINDOW_MS } = sharedNet;
const MAP = 'windy_meadow';
const Y = 640;
const BURST_ATTEMPTS = 3;

test.afterAll(disconnectPlacementClient);

/** Buttons của các frame `move:input` (payload `[seq, buttons]`). */
function buttonsOf(args: readonly unknown[]): number {
  const input = args[0];
  return Array.isArray(input) && typeof input[1] === 'number' ? input[1] : Number.NaN;
}

test('NT1-35, CHAT-08: Enter mở, gõ không di chuyển (buttons 0), Enter gửi, Esc thu gọn, D đi lại', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const frames = recordSocketFrames(page);
  const me = await enterWorld(page, request, { place: { mapId: MAP, x: 2550, y: Y }, namePrefix: 'Kbd' });
  const x0 = (await waitStanding(page)).predicted.x;

  const input = await openChatWithEnter(page);
  const typingFrom = frames.frames.length;
  await page.keyboard.type('aaddd   ');
  await page.keyboard.press('Space');
  await expect(input).toHaveValue('aaddd    ');
  await expect(page.getByTestId(TID.chatCounter)).toHaveAttribute(
    'data-value',
    String(chatLength(normalizeChatText('aaddd    '))),
  );
  // Vài nhịp input trong lúc vẫn đang gõ: chờ theo số frame `move:input`, không theo đồng hồ.
  const inputsSince = () => frames.sent('move:input').filter((f) => f.index >= typingFrom);
  await expect.poll(() => inputsSince().length, { timeout: WAIT.stateMs }).toBeGreaterThanOrEqual(5);
  const xTyping = selfOf(await readDebug(page)).predicted.x;
  const typed = inputsSince();
  await page.keyboard.press('Enter'); // gửi; PC trả focus cho nhân vật
  await expect(mapLinesFrom(page, labelOf(me)).filter({ hasText: 'aaddd' })).toHaveCount(1);
  await expect(input).not.toBeFocused();
  await expect(input).toHaveValue('');
  await attachJson(testInfo, 'typing-inputs', { count: typed.length, buttons: typed.map((f) => buttonsOf(f.args)) });
  expect(Math.abs(xTyping - x0)).toBeLessThanOrEqual(0.01);
  expect(typed.every((f) => buttonsOf(f.args) === 0)).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');
  await page.keyboard.down('KeyD');
  try {
    await expect
      .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: WAIT.stateMs })
      .toBeGreaterThan(x0 + 30);
  } finally {
    await page.keyboard.up('KeyD');
  }
});

test('NT1-32: A ↔ B thấy tin nhau, tin mình đúng 1 lần, tên do server gắn, HTML hiện nguyên văn; C vào sau thấy 0 tin cũ', async ({
  page,
  browser,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(420_000);
  const pageB = await (await openSecondOrigin(browser, baseURL)).newPage();
  const dialogs: string[] = [];
  for (const p of [page, pageB]) {
    p.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
  }
  const a = await enterWorld(page, request, { place: { mapId: MAP, x: 2600, y: Y }, namePrefix: 'ChA' });
  const b = await enterWorld(pageB, request, { place: { mapId: MAP, x: 2800, y: Y }, namePrefix: 'ChB' });
  const labelA = labelOf(a);
  const labelB = labelOf(b);
  const instance = (await readDebug(page)).map?.instanceId;
  expect((await readDebug(pageB)).map?.instanceId, 'A và B cùng khu').toBe(instance);
  const eidA = (await waitForPartner(pageB, labelA)).eid;
  const eidB = (await waitForPartner(page, labelB)).eid;

  const tag = String(Date.now() % 100_000);
  const textA = `chao tu A ${tag}`;
  const textB = `chao tu B ${tag}`;
  const img = '<img src=x onerror=alert(1)>';
  const bold = '<b>x</b>';
  await expandChat(pageB);
  await sendChatWithKeys(page, textA);
  await expect(mapLinesFrom(pageB, labelA)).toHaveCount(1);
  await sendChatWithKeys(pageB, textB);
  await expect(mapLinesFrom(page, labelB)).toHaveCount(1);
  await sendChatWithKeys(page, img);
  await sendChatWithKeys(pageB, bold);
  for (const p of [page, pageB]) {
    await expandChat(p);
    await expect(mapLinesFrom(p, labelA)).toHaveCount(2);
    await expect(mapLinesFrom(p, labelB)).toHaveCount(2);
    expect(await mapTextsFrom(p, labelA)).toEqual([textA, img]);
    expect(await mapTextsFrom(p, labelB)).toEqual([textB, bold]);
    await expect(mapLinesFrom(p, labelA).first()).toHaveAttribute('data-from-eid', String(eidA));
    await expect(mapLinesFrom(p, labelB).first()).toHaveAttribute('data-from-eid', String(eidB));
    await expect(p.getByTestId(TID.chatLog).locator('img, b')).toHaveCount(0);
  }
  // Tin của mình: đúng một dòng mỗi tin (hiện khi `chat:message` về, không hiện trước), có `data-mine`.
  await expect(mapLinesFrom(page, labelA).and(page.locator('[data-mine="true"]'))).toHaveCount(2);
  await expect(mapLinesFrom(pageB, labelB).and(pageB.locator('[data-mine="true"]'))).toHaveCount(2);
  await expect(page.getByTestId(TID.chatLineFrom).getByText(fromPrefix(labelB), { exact: true })).toHaveCount(2);

  // C vào sau, cùng khu: 0 dòng cũ của A/B. A gửi một tin mốc SAU khi C vào: C thấy tin mốc thì mọi tin cũ (nếu server
  // có gửi lại lịch sử) đã phải tới trước nó, nên không cần chờ theo đồng hồ.
  const pageC = await (await openSameOrigin(browser, baseURL)).newPage();
  await enterWorld(pageC, request, { place: { mapId: MAP, x: 2700, y: Y }, namePrefix: 'ChC' });
  expect((await readDebug(pageC)).map?.instanceId, 'C cùng khu với A, B').toBe(instance);
  await expandChat(pageC);
  const marker = `moc ${tag}`;
  await sendChatWithKeys(page, marker);
  await expect(mapLinesFrom(pageC, labelA).filter({ hasText: marker })).toHaveCount(1);
  const seenByC = { a: await mapTextsFrom(pageC, labelA), b: await mapTextsFrom(pageC, labelB) };
  await attachJson(testInfo, 'chat-pair', { instance, eidA, eidB, dialogs, seenByC });
  expect(seenByC).toEqual({ a: [marker], b: [] });
  expect(dialogs).toEqual([]);
});

test('Hạn mức 5 tin / 10 s: tin thứ 6 bị chặn (RATE_LIMITED, đếm ngược), đúng 5 chat:send; hết hạn thì gửi được', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(300_000);
  await installPageSocketOrder(page);
  const me = await enterWorld(page, request, { place: { mapId: MAP, x: 2650, y: Y }, namePrefix: 'Rte' });
  const lines = mapLinesFrom(page, labelOf(me));
  const attempts: unknown[] = [];
  for (let attempt = 1; attempt <= BURST_ATTEMPTS; attempt += 1) {
    const before = await lines.count();
    const texts = Array.from({ length: CHAT_RATE_COUNT + 1 }, (_, i) => `tin ${attempt}.${i + 1}`);
    const burst = await chatBurstInPage(page, texts, WAIT.stateMs);
    const first = burst.sends[0];
    const last = burst.sends[CHAT_RATE_COUNT];
    if (first === undefined || last === undefined) throw new Error('loạt tin thiếu mốc gửi');
    const spanMs = last.t - first.t;
    attempts.push({ attempt, spanMs, burst });
    if (spanMs >= CHAT_RATE_WINDOW_MS) {
      // Điều kiện trước chưa đạt (máy quá chậm): chờ mọi mốc gửi hết hạn rồi làm lại.
      testInfo.annotations.push({ type: 'rate-burst-redo', description: `lần ${attempt}: ${Math.round(spanMs)} ms` });
      await page.waitForFunction((t) => performance.now() >= t, last.t + CHAT_RATE_WINDOW_MS + 500, {
        timeout: CHAT_RATE_WINDOW_MS * 3,
      });
      continue;
    }
    await expect(lines).toHaveCount(before + CHAT_RATE_COUNT);
    expect(burst.noticeCode).toBe('RATE_LIMITED');
    expect(burst.lastValue).toBe(last.text);
    const pattern = new RegExp(vi.chat.notice.RATE_LIMITED.replace('{s}', '\\d+').replace(/[.?]/g, '\\$&'));
    expect(burst.noticeText).toMatch(pattern); // chữ lúc vừa hiện (đếm ngược hết thì thông báo tự ẩn)
    await expect(page.getByTestId(TID.chatInput)).toHaveValue(last.text);
    const sendsInBurst = (await readPageSocketOrder(page)).filter(
      (f) => f.dir === 'sent' && f.event === 'chat:send' && f.at >= first.t,
    );
    expect(sendsInBurst).toHaveLength(CHAT_RATE_COUNT);
    const until = burst.until ?? Number.NaN;
    expect(Number.isFinite(until)).toBe(true);
    await page.waitForFunction((t) => performance.now() >= t + 500, until, { timeout: CHAT_RATE_WINDOW_MS * 3 });
    await page.getByTestId(TID.chatInput).focus();
    await page.keyboard.press('Enter');
    await expect(lines).toHaveCount(before + CHAT_RATE_COUNT + 1);
    const sendsAfter = (await readPageSocketOrder(page)).filter(
      (f) => f.dir === 'sent' && f.event === 'chat:send' && f.at >= first.t,
    );
    await attachJson(testInfo, 'chat-rate', { attempts, until, sends: sendsAfter.length });
    expect(sendsAfter).toHaveLength(CHAT_RATE_COUNT + 1);
    return;
  }
  await attachJson(testInfo, 'chat-rate', { attempts });
  throw new Error(`${BURST_ATTEMPTS} lần gửi liền đều không nằm gọn trong ${CHAT_RATE_WINDOW_MS} ms (máy quá chậm)`);
});

test('Qua cổng: Enter lúc đang tải map giữ chữ và báo OFFLINE, không có chat:send tới ack map:ready', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  await installPageSocketOrder(page);
  const frames = recordSocketFrames(page);
  const me = await enterWorld(page, request, {
    place: { mapId: MAP, x: 150, y: Y, facing: 'LEFT' },
    namePrefix: 'Off',
  });
  const draft = `giu chu ${Date.now() % 100_000}`;
  const input = await openChatWithEnter(page);
  await input.fill(draft);
  await page.keyboard.press('Escape'); // bỏ focus + thu gọn, chữ vẫn giữ
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');

  const from = frames.frames.length;
  await armChatOnNextMapEnter(page, WAIT.travelMs); // cài trước khi đi: không lỡ map:enter dù Playwright chậm
  await page.keyboard.down('KeyA');
  const submit = await armedPortalChatResult(page).finally(() => page.keyboard.up('KeyA'));
  expect(submit.ok, submit.why).toBe(true);
  await expect(page.getByTestId(TID.chatNotice)).toHaveAttribute('data-code', 'OFFLINE');
  await expect(page.getByTestId(TID.chatNotice)).toHaveText(vi.chat.notice.OFFLINE);
  await expect(input).toHaveValue(draft);

  const enter = await frames.waitForReceived('map:enter', (f) => payloadOf(f).reason === 'portal', { fromIndex: from });
  await expect.poll(async () => (await readDebug(page)).connection, { timeout: WAIT.travelMs }).toBe('active');
  // Frame của Playwright có thể tới trễ: chờ tới khi log có ack map:ready của lượt qua cổng này.
  await expect.poll(() => (lastReadyAck(frames)?.index ?? -1) > enter.index, { timeout: WAIT.stateMs }).toBe(true);
  const ack = lastReadyAck(frames);
  // Thứ tự trong trang (performance.now()): map:enter → Enter trong ô chat → ack map:ready.
  const order = await readPageSocketOrder(page);
  const isPortalEnter = (f: SocketFrame) =>
    f.dir === 'received' && f.event === 'map:enter' && payloadOf(f).reason === 'portal';
  const enterInPage = order.filter(isPortalEnter).pop();
  const readyIds = new Set(
    order
      .filter((f) => f.dir === 'sent' && f.event === 'map:ready' && f.index > (enterInPage?.index ?? 0))
      .map((f) => f.ackId),
  );
  const ackInPage = order.find((f) => f.type === 'ack' && f.dir === 'received' && readyIds.has(f.ackId));
  const sendsInLoading = frames
    .sent('chat:send')
    .filter((f) => f.index > enter.index && (ack === undefined || f.index < ack.index));
  await attachJson(testInfo, 'portal-offline', {
    submit,
    enterInPageAt: enterInPage?.at ?? null,
    ackInPageAt: ackInPage?.at ?? null,
    sendsInLoading,
  });
  expect(sendsInLoading).toEqual([]);
  expect(enterInPage, 'map:enter trong thứ tự của trang').toBeDefined();
  expect(ackInPage, 'ack map:ready trong thứ tự của trang').toBeDefined();
  expect(submit.submitAt).toBeGreaterThan(enterInPage?.at ?? Number.POSITIVE_INFINITY);
  expect(submit.submitAt, 'Enter trước ack map:ready').toBeLessThan(ackInPage?.at ?? Number.NEGATIVE_INFINITY);

  // Vào map mới rồi Enter gửi được chữ đã giữ.
  await input.focus();
  await page.keyboard.press('Enter');
  await expect(mapLinesFrom(page, labelOf(me)).filter({ hasText: draft })).toHaveCount(1);
  await expect.poll(() => frames.sent('chat:send').length, { timeout: WAIT.stateMs }).toBe(1);
});
