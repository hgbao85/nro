// Cấu hình trình duyệt quan sát (NT1-37, NT1-38): Chromium bản đầy đủ ở chế độ headless mới, dựng hình WebGL bằng GPU
// (`channel: 'chromium'`, giống project perf, A-353), hoặc Chrome/Edge cài sẵn theo DW_E2E_CHANNEL.
// - desktop: `Desktop Chrome` của Playwright (1280×720, DPR 1), như project perf;
// - mobile: màn ngang 740×360, isMobile + hasTouch, DPR 2,625 và user agent của Pixel 7 (client tự giới hạn DPR ở 2),
//   CPU làm chậm `--cpu-throttle` lần qua CDP sau khi đã vào thế giới.
import type { BrowserContextOptions } from 'playwright';

export interface DeviceDescriptor {
  userAgent: string;
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export const MOBILE_VIEWPORT = { width: 740, height: 360 } as const;
export const MOBILE_DPR = 2.625;

export interface ObserverProfile {
  name: 'desktop' | 'mobile';
  /** Kênh trình duyệt cho `chromium.launch`. */
  channel: string;
  headless: boolean;
  context: BrowserContextOptions;
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
  /** Hệ số CPU throttle (1 = không làm chậm). */
  cpuThrottle: number;
}

export interface ProfileInput {
  mode: 'desktop' | 'mobile';
  channel: string | null;
  headed: boolean;
  cpuThrottle: number;
  /** `devices['Desktop Chrome']` và `devices['Pixel 7']` của Playwright. */
  desktop: DeviceDescriptor;
  pixel: DeviceDescriptor;
}

export function buildObserverProfile(input: ProfileInput): ObserverProfile {
  const channel = input.channel ?? 'chromium';
  const headless = !input.headed;
  if (input.mode === 'desktop') {
    const d = input.desktop;
    return {
      name: 'desktop',
      channel,
      headless,
      context: {
        userAgent: d.userAgent,
        viewport: { ...d.viewport },
        deviceScaleFactor: d.deviceScaleFactor,
        isMobile: d.isMobile,
        hasTouch: d.hasTouch,
        locale: 'vi-VN',
      },
      viewport: { ...d.viewport },
      deviceScaleFactor: d.deviceScaleFactor,
      isMobile: d.isMobile,
      hasTouch: d.hasTouch,
      cpuThrottle: 1,
    };
  }
  const viewport = { ...MOBILE_VIEWPORT };
  return {
    name: 'mobile',
    channel,
    headless,
    context: {
      userAgent: input.pixel.userAgent,
      viewport,
      screen: viewport,
      deviceScaleFactor: MOBILE_DPR,
      isMobile: true,
      hasTouch: true,
      locale: 'vi-VN',
    },
    viewport,
    deviceScaleFactor: MOBILE_DPR,
    isMobile: true,
    hasTouch: true,
    cpuThrottle: input.cpuThrottle,
  };
}
