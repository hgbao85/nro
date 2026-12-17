import { describe, expect, it } from 'vitest';
import { DEFAULTS, parseLoadArgs } from './cli-args';

const ACCEPTANCE = ['--count', '20', '--map', 'dawn_village', '--duration', '300', '--spread', '600'];

describe('parseLoadArgs', () => {
  it('nhận đúng lệnh nghiệm thu NT1-38 và điền mặc định', () => {
    const r = parseLoadArgs(ACCEPTANCE);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.args).toEqual({
      count: 20,
      map: 'dawn_village',
      durationSec: 300,
      spreadPx: 600,
      seed: DEFAULTS.seed,
      warmupSec: DEFAULTS.warmupSec,
      rampMs: DEFAULTS.rampMs,
      pollMs: DEFAULTS.pollMs,
      chatEverySec: DEFAULTS.chatEverySec,
      observer: 'desktop',
      cpuThrottle: 4,
      server: null,
      client: null,
      out: null,
      headed: false,
    });
  });

  it('bỏ qua `--` đứng riêng do pnpm chuyển tiếp', () => {
    expect(parseLoadArgs(['--', ...ACCEPTANCE]).kind).toBe('ok');
  });

  it('nhận các tuỳ chọn và chuẩn hoá URL về origin', () => {
    const r = parseLoadArgs([
      ...ACCEPTANCE,
      '--observer',
      'mobile',
      '--cpu-throttle',
      '6',
      '--seed',
      '4294967295',
      '--chat-every',
      '0',
      '--server',
      'http://127.0.0.1:3100/',
      '--client',
      'http://localhost:5190/x',
      '--out',
      'kq.json',
      '--headed',
    ]);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.args).toMatchObject({
      observer: 'mobile',
      cpuThrottle: 6,
      seed: 4_294_967_295,
      chatEverySec: 0,
      server: 'http://127.0.0.1:3100',
      client: 'http://localhost:5190',
      out: 'kq.json',
      headed: true,
    });
  });

  it.each([
    [['--map', 'dawn_village', '--duration', '300', '--spread', '600'], 'Thiếu --count'],
    [['--count', '20', '--duration', '300', '--spread', '600'], 'Thiếu --map'],
    [['--count', '20', '--map', 'dawn_village', '--spread', '600'], 'Thiếu --duration'],
    [['--count', '20', '--map', 'dawn_village', '--duration', '300'], 'Thiếu --spread'],
  ])('thiếu tham số bắt buộc → lỗi nêu tên (%#)', (argv, text) => {
    const r = parseLoadArgs(argv);
    expect(r.kind).toBe('error');
    if (r.kind === 'error') expect(r.message).toContain(text);
  });

  it.each([
    ['--count', '0'],
    ['--count', '1000'],
    ['--count', '2.5'],
    ['--count', '-1'],
    ['--duration', '9'],
    ['--duration', '3601'],
    ['--poll-ms', '499'],
    ['--cpu-throttle', '0'],
  ])('%s %s ngoài khoảng → lỗi', (flag, value) => {
    const argv = [...ACCEPTANCE];
    const i = argv.indexOf(flag);
    if (i >= 0) argv[i + 1] = value;
    else argv.push(flag, value);
    const r = parseLoadArgs(argv);
    expect(r.kind).toBe('error');
    if (r.kind === 'error') expect(r.message).toContain(flag);
  });

  it('map lạ → lỗi liệt kê MAP_IDS', () => {
    const r = parseLoadArgs(['--count', '1', '--map', 'nowhere', '--duration', '10', '--spread', '0']);
    expect(r.kind).toBe('error');
    if (r.kind === 'error') expect(r.message).toMatch(/dawn_village, windy_meadow/);
  });

  it('cờ lạ, observer lạ, URL sai → lỗi', () => {
    for (const extra of [
      ['--bogus', '1'],
      ['--observer', 'tablet'],
      ['--server', 'ftp://x'],
      ['--client', 'không'],
    ]) {
      expect(parseLoadArgs([...ACCEPTANCE, ...extra]).kind).toBe('error');
    }
  });

  it('--help', () => {
    expect(parseLoadArgs(['--help']).kind).toBe('help');
  });
});
