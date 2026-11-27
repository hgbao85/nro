import { describe, expect, it } from 'vitest';
import { HAIR_COLOR_COUNT, OUTFIT_COLOR_COUNT, RACE_IDS } from './appearance-options';
import { getRace, hairColorHex, outfitPalette, RACE_LIST, RACES } from './races';

const HEX = /^#[0-9a-f]{6}$/;

describe('RACES', () => {
  it('đủ 3 tộc theo thứ tự HUMAN, SPIRIT, BLOOD với tên hiển thị', () => {
    expect(RACE_LIST.map((r) => r.id)).toEqual(['HUMAN', 'SPIRIT', 'BLOOD']);
    expect(RACE_IDS).toEqual(['HUMAN', 'SPIRIT', 'BLOOD']);
    expect(RACES.HUMAN.displayName).toBe('Nhân Tộc');
    expect(RACES.SPIRIT.displayName).toBe('Linh Tộc');
    expect(RACES.BLOOD.displayName).toBe('Huyết Tộc');
    for (const id of RACE_IDS) expect(getRace(id).id).toBe(id);
  });

  it('chỉ số gốc cấp 1 khớp MASTER_SPEC.md Phần 4.1 (CRIT/DODGE theo basis point)', () => {
    expect(RACES.HUMAN.baseStats).toEqual({ hp: 200, ki: 200, atk: 20, def: 10, critBp: 300, dodgeBp: 300 });
    expect(RACES.SPIRIT.baseStats).toEqual({ hp: 180, ki: 280, atk: 16, def: 9, critBp: 200, dodgeBp: 400 });
    expect(RACES.BLOOD.baseStats).toEqual({ hp: 170, ki: 180, atk: 26, def: 8, critBp: 500, dodgeBp: 200 });
    expect(RACES.SPIRIT.kiRegenBonusBp).toBe(5000); // +50 % tốc độ hồi KI
  });

  it('bảng màu đủ 4 màu tóc, 3 bộ trang phục, mã hex hợp lệ', () => {
    for (const r of RACE_LIST) {
      const p = r.palette;
      expect(p.hairColors).toHaveLength(HAIR_COLOR_COUNT);
      expect(p.outfitColors).toHaveLength(OUTFIT_COLOR_COUNT);
      const all = [p.skin, p.eyes, ...Object.values(p.accents), ...p.hairColors];
      for (const o of p.outfitColors) all.push(o.main, o.trim);
      for (const hex of all) expect(hex).toMatch(HEX);
    }
  });

  it('trang phục Nhân Tộc theo D-41', () => {
    expect(RACES.HUMAN.palette.outfitColors).toEqual([
      { main: '#3f6db0', trim: '#7a5233' },
      { main: '#3f7a4a', trim: '#d8c6a0' },
      { main: '#2f4a7a', trim: '#7a5233' },
    ]);
  });

  it('màu da mặc định và màu cố định theo ASSETS.md mục 4.7', () => {
    expect(RACES.HUMAN.palette.skin).toBe('#d9a57a');
    expect(RACES.SPIRIT.palette.skin).toBe('#d6d0ea');
    expect(RACES.BLOOD.palette.skin).toBe('#6f6862');
    expect(RACES.SPIRIT.palette.accents).toEqual({ rune: '#5fe3d2', crystal: '#bff4ff' });
    expect(RACES.BLOOD.palette.accents).toEqual({ vein: '#b3202a', horn: '#8c7f6d' });
  });

  it('tra màu theo appearance, ngoài phạm vi thì ném lỗi', () => {
    expect(hairColorHex('SPIRIT', 1)).toBe('#b7a2e0');
    expect(outfitPalette('BLOOD', 2)).toEqual({ main: '#5b3b2b', trim: '#a1262b' });
    expect(() => hairColorHex('HUMAN', HAIR_COLOR_COUNT)).toThrow(RangeError);
    expect(() => outfitPalette('HUMAN', -1)).toThrow(RangeError);
  });
});
