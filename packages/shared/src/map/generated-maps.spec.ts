// File .tmj trong content/maps phải đúng bằng output của bộ sinh tất định (content/maps/tools).
// Sinh lại sau khi sửa thiết kế: pnpm --filter @dw/shared exec vitest run src/map/generated-maps.spec.ts -u
import { describe, expect, it } from 'vitest';
import { generateMapFiles } from '../../content/maps/tools';
import { MAP_FILES, MAP_IDS } from './map-registry';

describe('bộ sinh map', () => {
  const files = generateMapFiles();

  it('sinh đúng một file cho mỗi map trong MAP_IDS', () => {
    expect(files.map((f) => f.mapId).sort()).toEqual([...MAP_IDS].sort());
    for (const f of files) expect(MAP_FILES[f.mapId as keyof typeof MAP_FILES]).toBe(f.fileName);
  });

  it('tất định: hai lần sinh cho cùng kết quả', () => {
    expect(generateMapFiles()).toEqual(files);
  });

  it.each(files.map((f) => [f.fileName, f] as const))('%s khớp file đã commit', async (fileName, file) => {
    await expect(file.content).toMatchFileSnapshot(`../../content/maps/${fileName}`);
  });
});
