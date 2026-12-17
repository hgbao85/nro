import { devices } from 'playwright';
import { describe, expect, it } from 'vitest';
import { buildObserverProfile, MOBILE_DPR, MOBILE_VIEWPORT } from './observer-profiles';

const desktop = devices['Desktop Chrome'];
const pixel = devices['Pixel 7'];
if (desktop === undefined || pixel === undefined) throw new Error('Playwright thiếu mô tả thiết bị');

describe('buildObserverProfile', () => {
  it('desktop: Desktop Chrome 1280×720 DPR 1, Chromium bản đầy đủ headless mới, không throttle', () => {
    const p = buildObserverProfile({ mode: 'desktop', channel: null, headed: false, cpuThrottle: 4, desktop, pixel });
    expect(p).toMatchObject({
      name: 'desktop',
      channel: 'chromium',
      headless: true,
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
      cpuThrottle: 1,
    });
    expect(p.context.userAgent).toBe(desktop.userAgent);
  });

  it('mobile: 740×360, isMobile + hasTouch, DPR 2,625, UA Pixel 7, CPU throttle theo tham số', () => {
    const p = buildObserverProfile({ mode: 'mobile', channel: 'msedge', headed: true, cpuThrottle: 4, desktop, pixel });
    expect(p).toMatchObject({
      name: 'mobile',
      channel: 'msedge',
      headless: false,
      viewport: MOBILE_VIEWPORT,
      deviceScaleFactor: MOBILE_DPR,
      isMobile: true,
      hasTouch: true,
      cpuThrottle: 4,
    });
    expect(p.context).toMatchObject({
      viewport: { width: 740, height: 360 },
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
      userAgent: pixel.userAgent,
    });
  });
});
