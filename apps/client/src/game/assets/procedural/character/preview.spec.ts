// Preview màn tạo nhân vật dùng chung bộ sinh với trong game (MASTER_SPEC.md Phần 4.5, ROADMAP P1-38).
import type { Appearance } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterTextureKey } from '../../texture-keys';
import type { PixelContext } from '../canvas-glue';
import { cropImage, pixelHash, scaleNearest } from '../pixel-image';
import { CharacterSheetFactory } from './character-factory';
import { characterPreviewFrame, drawCharacterPreview, previewAnimInfo, type PreviewCanvas } from './preview';
import { characterFrameRect } from './sheet-layout';

interface Put {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

function fakeCanvas(): { canvas: PreviewCanvas; puts: Put[] } {
  const puts: Put[] = [];
  const ctx: PixelContext = {
    createImageData: (width, height) => ({
      width,
      height,
      colorSpace: 'srgb',
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData: (img) => {
      puts.push({ data: new Uint8ClampedArray(img.data), width: img.width, height: img.height });
    },
  };
  return { canvas: { width: 300, height: 150, getContext: () => ctx }, puts };
}

const LOOK: Appearance = { gender: 'FEMALE', hairStyle: 1, hairColor: 2, outfitColor: 2 };

interface CpuClock {
  cpuUsage(): { user: number; system: number };
}

/**
 * Thời gian CPU (ms) của tiến trình test thay cho đồng hồ tường: ngân sách 100 ms là lượng việc của một lần cập nhật,
 * không tính thời gian chờ CPU khi máy đang chạy song song nhiều bộ test (đồng hồ tường đo được tới ~350 ms lúc đó).
 */
function cpuNowMs(): number {
  const proc = (globalThis as { process?: CpuClock }).process;
  if (proc === undefined) return performance.now();
  const { user, system } = proc.cpuUsage();
  return (user + system) / 1000;
}

describe('drawCharacterPreview', () => {
  it('vẽ đúng pixel của texture trong game (cùng bộ sinh, cùng key)', () => {
    const { canvas, puts } = fakeCanvas();
    drawCharacterPreview(canvas, 'SPIRIT', LOOK, { scale: 3 });
    expect([canvas.width, canvas.height]).toEqual([96, 96]);
    expect(puts).toHaveLength(1);
    const rect = characterFrameRect('idle', 0);
    const ingame = new CharacterSheetFactory().composeSheet('SPIRIT', LOOK);
    const expected = scaleNearest(cropImage(ingame, rect.x, rect.y, rect.width, rect.height), 3);
    expect(puts[0]?.data).toEqual(expected.data);
    expect(characterTextureKey('SPIRIT', LOOK)).toBe('char_spirit_h1_c2_o2_g1');
  });

  it('chỉ số frame quấn vòng theo animation; thông tin animation cho vòng lặp React', () => {
    expect(characterPreviewFrame('HUMAN', LOOK, 'IDLE', 5).data).toEqual(
      characterPreviewFrame('HUMAN', LOOK, 'IDLE', 1).data,
    );
    expect(characterPreviewFrame('HUMAN', LOOK, 'WALK', 0).data).not.toEqual(
      characterPreviewFrame('HUMAN', LOOK, 'WALK', 3).data,
    );
    expect(previewAnimInfo('JUMP')).toMatchObject({ frames: 2, fps: 10, loop: false });
    expect(previewAnimInfo('RUN')).toMatchObject({ frames: 6, fps: 14, loop: true });
  });

  it('đổi giới tính/tộc/tóc/màu thì preview đổi ngay, mỗi lần cập nhật ≤ 100 ms', () => {
    const { canvas, puts } = fakeCanvas();
    const looks: [Parameters<typeof drawCharacterPreview>[1], Appearance][] = [
      ['BLOOD', { gender: 'MALE', hairStyle: 3, hairColor: 1, outfitColor: 0 }],
      ['BLOOD', { gender: 'FEMALE', hairStyle: 3, hairColor: 1, outfitColor: 0 }],
      ['HUMAN', { gender: 'FEMALE', hairStyle: 3, hairColor: 1, outfitColor: 0 }],
      ['HUMAN', { gender: 'FEMALE', hairStyle: 0, hairColor: 1, outfitColor: 0 }],
      ['HUMAN', { gender: 'FEMALE', hairStyle: 0, hairColor: 3, outfitColor: 2 }],
    ];
    for (const [race, look] of looks) {
      const t0 = cpuNowMs();
      drawCharacterPreview(canvas, race, look);
      expect(cpuNowMs() - t0).toBeLessThanOrEqual(100);
    }
    expect(new Set(puts.map((p) => pixelHash({ width: p.width, height: p.height, data: p.data }))).size).toBe(
      looks.length,
    );
  });
});
