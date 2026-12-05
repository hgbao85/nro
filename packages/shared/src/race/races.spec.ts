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

  it('trang phục theo D-48 (đỏ thẫm/lam chàm/xanh rêu cho Nhân Tộc, không cam, D-41)', () => {
    expect(RACES.HUMAN.palette.outfitColors).toEqual([
      { main: '#c0263a', trim: '#eeeff5' }, // đỏ thẫm + trắng
      { main: '#3346a8', trim: '#eeeff5' }, // lam chàm + trắng
      { main: '#5b8a3c', trim: '#2c2833' }, // xanh rêu + đen
    ]);
    expect(RACES.SPIRIT.palette.outfitColors).toEqual([
      { main: '#f1ecdf', trim: '#2fb5a5' }, // trắng ngà + ngọc lam
      { main: '#b9a3e3', trim: '#c8cbd8' }, // tím nhạt + bạc
      { main: '#2c3570', trim: '#2fb5a5' }, // lam đêm + ngọc lam
    ]);
    expect(RACES.BLOOD.palette.outfitColors).toEqual([
      { main: '#3b3746', trim: '#b3202e' }, // đen sắt + đỏ thẫm
      { main: '#565b66', trim: '#b3202e' }, // xám thép + đỏ thẫm
      { main: '#6e4a2c', trim: '#2c2833' }, // đồng sẫm + đen
    ]);
  });

  it('màu da mặc định và màu cố định theo ASSETS.md mục 4.7', () => {
    expect(RACES.HUMAN.palette.skin).toBe('#e9c9b8');
    expect(RACES.SPIRIT.palette.skin).toBe('#d2cbeb');
    expect(RACES.BLOOD.palette.skin).toBe('#7b746e');
    expect(RACES.SPIRIT.palette.accents).toEqual({ rune: '#5fe3d2', crystal: '#bff4ff' });
    expect(RACES.BLOOD.palette.accents).toEqual({ vein: '#d0253a', horn: '#cdbf9f' });
  });

  it('tra màu theo appearance, ngoài phạm vi thì ném lỗi', () => {
    expect(hairColorHex('SPIRIT', 1)).toBe('#9b6ee0');
    expect(outfitPalette('BLOOD', 2)).toEqual({ main: '#6e4a2c', trim: '#2c2833' });
    expect(() => hairColorHex('HUMAN', HAIR_COLOR_COUNT)).toThrow(RangeError);
    expect(() => outfitPalette('HUMAN', -1)).toThrow(RangeError);
  });
});
