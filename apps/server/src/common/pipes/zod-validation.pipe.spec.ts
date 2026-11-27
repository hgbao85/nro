import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../errors/app-error';
import { zodIssuesToFields } from '../errors/zod-fields';
import { ZodValidationPipe } from './zod-validation.pipe';

const schema = z.object({ username: z.string().min(4), acceptTerms: z.literal(true).optional() }).strict();

function errorOf(fn: () => unknown): AppError {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected AppError');
}

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(schema);

  it('hợp lệ → trả object mới do zod tạo', () => {
    const input = { username: 'player_1' };
    const out = pipe.transform(input);
    expect(out).toEqual(input);
    expect(out).not.toBe(input);
  });

  it('khoá thừa (.strict) → 400 VALIDATION_FAILED, lỗi gốc ở `_root`', () => {
    const err = errorOf(() => pipe.transform({ username: 'player_1', role: 'ADMIN' }));
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.httpStatus).toBe(400);
    expect(Object.keys(err.details?.fields ?? {})).toEqual(['_root']);
  });

  it('lỗi ở acceptTerms → TERMS_NOT_ACCEPTED kèm details.fields', () => {
    const err = errorOf(() => pipe.transform({ username: 'ab', acceptTerms: false }));
    expect(err.code).toBe('TERMS_NOT_ACCEPTED');
    expect(Object.keys(err.details?.fields ?? {}).sort()).toEqual(['acceptTerms', 'username']);
  });

  it('body không phải object → VALIDATION_FAILED', () => {
    expect(errorOf(() => pipe.transform(undefined)).code).toBe('VALIDATION_FAILED');
  });
});

describe('zodIssuesToFields', () => {
  it('khoá "__proto__" không làm bẩn prototype', () => {
    const fields = zodIssuesToFields([{ code: 'custom', path: ['__proto__'], message: 'bad' }]);
    expect(Object.getPrototypeOf(fields)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(fields, '__proto__')).toBe(true);
  });
});
