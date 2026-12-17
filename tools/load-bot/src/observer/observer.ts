// Trình duyệt quan sát của lượt tải (NT1-37, NT1-38): thư viện Playwright (không phải test runner), Chromium bản đầy đủ
// headless mới dựng hình bằng GPU. Đăng nhập bằng UI như người chơi (test id D-18), vào thế giới, tự đi về tâm dải nếu
// lệch, rồi đứng yên; mobile thì bật CPU throttle sau khi đã vào thế giới (đăng nhập và tải module không bị làm chậm).
// Trong cửa sổ đo đọc `__DW_DEBUG__` mỗi giây (lần đọc lỗi và trang sập/đóng được đếm, A-380); cuối cửa sổ chép
// `smoothness`.
import { chromium, devices, type Browser, type BrowserContext, type Page } from 'playwright';
import { SetupError } from '../setup-error';
import type { ObserverAccount } from './observer-account';
import type { ObserverCoverage } from './observer-report';
import { buildObserverProfile, type ObserverProfile } from './observer-profiles';
import { PageSampleSchema, RENDERER_SCRIPT, SAMPLE_SCRIPT, SMOOTHNESS_SCRIPT, type PageSample } from './page-scripts';

const NAV_TIMEOUT_MS = 90_000;
const UI_TIMEOUT_MS = 60_000;
const ENTER_TIMEOUT_MS = 90_000;
const NUDGE_TOLERANCE_PX = 48;
const NUDGE_TIMEOUT_MS = 30_000;
export const OBSERVER_SAMPLE_MS = 1_000;

const TID = {
  loginUsername: 'login-username',
  loginPassword: 'login-password',
  charPlay: 'char-play',
} as const;

export interface ObserverOptions {
  mode: 'desktop' | 'mobile';
  clientUrl: string;
  channel: string | null;
  headed: boolean;
  cpuThrottle: number;
  password: string;
  account: ObserverAccount;
  /** x mà trình quan sát đứng (tâm dải). */
  standX: number;
  instanceId: string;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class Observer {
  readonly samples: PageSample[] = [];
  renderer = 'không rõ';
  private sampling = false;
  private closing = false;
  private loopDone: Promise<void> = Promise.resolve();
  private missedSamples = 0;
  private lost = false;
  private windowStartedAt: number | null = null;
  private windowEndedAt: number | null = null;
  private lastSampleAt: number | null = null;

  private constructor(
    readonly profile: ObserverProfile,
    private readonly browser: Browser,
    private readonly context: BrowserContext,
    private readonly page: Page,
  ) {
    // Trang sập hoặc bị đóng ngoài close(): mọi lần đọc sau đó lỗi; phán định không được coi là đạt.
    const markLost = (): void => {
      if (!this.closing) this.lost = true;
    };
    page.on('crash', markLost);
    page.on('close', markLost);
  }

  static async open(opts: ObserverOptions): Promise<Observer> {
    const desktop = devices['Desktop Chrome'];
    const pixel = devices['Pixel 7'];
    if (desktop === undefined || pixel === undefined) throw new SetupError('Playwright thiếu mô tả thiết bị.');
    const profile = buildObserverProfile({
      mode: opts.mode,
      channel: opts.channel,
      headed: opts.headed,
      cpuThrottle: opts.cpuThrottle,
      desktop,
      pixel,
    });
    let browser: Browser;
    try {
      browser = await chromium.launch({ channel: profile.channel, headless: profile.headless });
    } catch (error) {
      throw new SetupError(
        `Không mở được trình duyệt quan sát (${profile.channel}): ${String(error)}. Chạy \`pnpm exec playwright install chromium\`.`,
      );
    }
    const context = await browser.newContext(profile.context);
    const page = await context.newPage();
    const observer = new Observer(profile, browser, context, page);
    try {
      await observer.enterWorld(opts);
    } catch (error) {
      await observer.close();
      throw error;
    }
    return observer;
  }

  /** Một lần đọc `__DW_DEBUG__`; trang đang dựng lại hoặc đọc lỗi → null. */
  private async read(): Promise<PageSample | null> {
    let raw: unknown;
    try {
      raw = await this.page.evaluate(SAMPLE_SCRIPT);
    } catch {
      return null;
    }
    const parsed = PageSampleSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  private async waitFor(what: string, timeoutMs: number, ok: (s: PageSample) => boolean): Promise<PageSample> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const s = await this.read();
      if (s !== null && ok(s)) return s;
      if (Date.now() > deadline) throw new SetupError(`Trình quan sát: quá ${timeoutMs / 1000} s chưa thấy ${what}.`);
      await sleep(200);
    }
  }

  private async enterWorld(opts: ObserverOptions): Promise<void> {
    const page = this.page;
    await page.goto(`${opts.clientUrl}/`, { waitUntil: 'commit', timeout: NAV_TIMEOUT_MS });
    await page.getByTestId(TID.loginUsername).waitFor({ state: 'visible', timeout: NAV_TIMEOUT_MS });
    await page.getByTestId(TID.loginUsername).fill(opts.account.username);
    await page.getByTestId(TID.loginPassword).fill(opts.password);
    const login = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/auth/login',
      { timeout: UI_TIMEOUT_MS },
    );
    await page.getByTestId(TID.loginPassword).press('Enter');
    const status = (await login).status();
    if (status !== 200) throw new SetupError(`Trình quan sát đăng nhập qua UI lỗi HTTP ${status}.`);
    await page.getByTestId(TID.charPlay).click({ timeout: UI_TIMEOUT_MS });
    const inWorld = await this.waitFor('vào thế giới', ENTER_TIMEOUT_MS, (s) => {
      return s.connection === 'active' && s.phase === 'shown' && s.mapId !== null && s.selfX !== null;
    });
    if (inWorld.instanceId !== opts.instanceId) {
      throw new SetupError(
        `Trình quan sát vào ${inWorld.instanceId ?? '?'}, khác instance của bot (${opts.instanceId}).`,
      );
    }
    await this.nudgeTo(opts.standX);
    this.renderer = String(await page.evaluate(RENDERER_SCRIPT));
    if (this.profile.cpuThrottle > 1) {
      const cdp = await this.context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: this.profile.cpuThrottle });
    }
  }

  /** Giữ phím mũi tên tới khi vị trí server cách `x` không quá 48 px (nhân vật quan sát bị dời ở lượt trước). */
  private async nudgeTo(x: number): Promise<void> {
    const start = await this.waitFor('vị trí nhân vật', UI_TIMEOUT_MS, (s) => s.selfX !== null);
    if (Math.abs((start.selfX ?? x) - x) <= NUDGE_TOLERANCE_PX) return;
    const key = (start.selfX ?? x) < x ? 'ArrowRight' : 'ArrowLeft';
    await this.page.keyboard.down(key);
    try {
      await this.waitFor(`nhân vật quan sát về x≈${x}`, NUDGE_TIMEOUT_MS, (s) => {
        return s.selfX !== null && Math.abs(s.selfX - x) <= NUDGE_TOLERANCE_PX;
      });
    } finally {
      await this.page.keyboard.up(key);
    }
    await sleep(1_000);
  }

  /** Bắt đầu đọc trang mỗi giây (bám lịch tuyệt đối). */
  beginWindow(): void {
    if (this.sampling) return;
    this.sampling = true;
    const start = Date.now();
    this.windowStartedAt = start;
    this.loopDone = (async () => {
      for (let k = 1; this.sampling; k += 1) {
        // Đọc lỗi (trang sập, đã đóng, rời màn Game, mẫu sai dạng) → giây đó không quan sát được: đếm ở `missedSamples`.
        const s = await this.read();
        if (this.sampling && s === null) this.missedSamples += 1;
        else if (this.sampling && s !== null) {
          this.samples.push(s);
          this.lastSampleAt = Date.now();
        }
        await sleep(Math.max(0, start + k * OBSERVER_SAMPLE_MS - Date.now()));
      }
    })();
  }

  /** Dừng đọc; trả bản sao `__DW_DEBUG__.smoothness` (null khi không đọc được). */
  async endWindow(): Promise<unknown> {
    if (this.sampling) this.windowEndedAt = Date.now();
    this.sampling = false;
    await this.loopDone;
    try {
      return (await this.page.evaluate(SMOOTHNESS_SCRIPT)) as unknown;
    } catch {
      return null;
    }
  }

  /** Độ phủ của cửa sổ đo (A-380). */
  coverage(): ObserverCoverage {
    const start = this.windowStartedAt;
    const end = this.windowEndedAt;
    return {
      missedSamples: this.missedSamples,
      lost: this.lost,
      windowMs: start === null || end === null ? null : end - start,
      lastSampleBeforeEndMs: end === null || this.lastSampleAt === null ? null : end - this.lastSampleAt,
    };
  }

  async close(): Promise<void> {
    this.closing = true;
    this.sampling = false;
    await this.context.close().catch(() => undefined);
    await this.browser.close().catch(() => undefined);
  }
}
