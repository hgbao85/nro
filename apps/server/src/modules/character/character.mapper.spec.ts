import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { toApiError } from '../../common/filters/to-api-error';
import { toCharacterSummary } from './character.mapper';
import { confirmNameMatches, isUniqueViolation } from './character.service';

describe('toCharacterSummary (PROTOCOL.md mục 10.3)', () => {
  const row = {
    id: '6f1c0000-0000-4000-8000-0000000000aa',
    name: 'Mây_Bạc',
    race: 'SPIRIT' as const,
    level: 1,
    appearance: { v: 1, gender: 'FEMALE', hairStyle: 2, hairColor: 1, outfitColor: 0 },
    mapId: 'dawn_village',
    createdAt: new Date('2026-12-01T08:30:00.000Z'),
  };

  it('đúng các trường công khai, bỏ `v`, giữ `gender`, createdAt ISO', () => {
    expect(toCharacterSummary(row)).toEqual({
      id: row.id,
      name: 'Mây_Bạc',
      race: 'SPIRIT',
      level: 1,
      appearance: { gender: 'FEMALE', hairStyle: 2, hairColor: 1, outfitColor: 0 },
      mapId: 'dawn_village',
      createdAt: '2026-12-01T08:30:00.000Z',
    });
  });

  it('JSON appearance hỏng → Error thường (500 INTERNAL), không phải ZodError (400 của client)', () => {
    let thrown: unknown;
    try {
      toCharacterSummary({ ...row, appearance: { v: 2 } });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(ZodError);
    expect(toApiError(thrown)).toMatchObject({ status: 500, unexpected: true });
    expect((thrown as Error).message).toContain(row.id);
  });
});

describe('confirmNameMatches (DATABASE.md mục 11.5)', () => {
  it('NFC + trim rồi so chính xác, phân biệt hoa thường', () => {
    expect(confirmNameMatches('  Mây_Bạc \n', 'Mây_Bạc')).toBe(true);
    expect(confirmNameMatches('Mây_Bạc', 'Mây_Bạc')).toBe(true); // NFD → NFC
    expect(confirmNameMatches('mây_bạc', 'Mây_Bạc')).toBe(false);
    expect(confirmNameMatches('Mây_Bac', 'Mây_Bạc')).toBe(false);
  });
});

describe('isUniqueViolation', () => {
  it('chỉ nhận P2002', () => {
    const err = (code: string) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });
    expect(isUniqueViolation(err('P2002'))).toBe(true);
    expect(isUniqueViolation(err('P2003'))).toBe(false);
    expect(isUniqueViolation(new Error('P2002'))).toBe(false);
  });
});
