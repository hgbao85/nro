import { type ArgumentsHost, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from '../errors/app-error';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { bodyParserErrorCode, toApiError } from './to-api-error';

describe('toApiError', () => {
  it('AppError giữ code, status, details và Retry-After', () => {
    const m = toApiError(AppError.rateLimited(42));
    expect(m).toEqual({
      status: 429,
      body: { error: { code: 'RATE_LIMITED', message: expect.any(String) } },
      retryAfterSec: 42,
      unexpected: false,
    });
    const v = toApiError(new AppError('VALIDATION_FAILED', 400, 'x', { fields: { a: ['b'] } }));
    expect(v.body).toEqual({ error: { code: 'VALIDATION_FAILED', message: 'x', details: { fields: { a: ['b'] } } } });
  });

  it('ZodError → 400 VALIDATION_FAILED kèm details.fields', () => {
    const r = z
      .object({ password: z.string().min(8) })
      .strict()
      .safeParse({ password: 'x', role: 'ADMIN' });
    expect(r.success).toBe(false);
    if (r.success) return;
    const m = toApiError(r.error);
    expect(m.status).toBe(400);
    expect(m.body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(m.body.error.details?.fields ?? {}).sort()).toEqual(['_root', 'password']);
  });

  it('HttpException của Nest → mã chuẩn theo status', () => {
    expect(toApiError(new NotFoundException('Cannot GET /x')).body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Không tìm thấy',
    });
    expect(toApiError(new ForbiddenException()).body.error.code).toBe('FORBIDDEN');
    expect(toApiError(new BadRequestException()).body.error.code).toBe('VALIDATION_FAILED');
  });

  it('lỗi body-parser: 413 và JSON hỏng', () => {
    expect(bodyParserErrorCode({ type: 'entity.too.large', status: 413 })).toBe('PAYLOAD_TOO_LARGE');
    expect(bodyParserErrorCode({ type: 'entity.parse.failed', status: 400 })).toBe('INVALID_JSON');
    expect(bodyParserErrorCode(new Error('x'))).toBeNull();
    expect(toApiError({ type: 'entity.too.large', status: 413 }).status).toBe(413);
  });

  it('Postgres/Redis không sẵn sàng → 503 SERVICE_UNAVAILABLE (AR-12)', () => {
    const prismaDown = new Prisma.PrismaClientInitializationError("Can't reach database server", '6.19.3');
    expect(toApiError(prismaDown).body.error.code).toBe('SERVICE_UNAVAILABLE');
    const redisDown = new Error("Stream isn't writeable and enableOfflineQueue options is false");
    expect(toApiError(redisDown)).toMatchObject({ status: 503, unexpected: false });
  });

  it('lỗi lạ → 500 INTERNAL, body không có stack hay thông điệp gốc', () => {
    const m = toApiError(new Error('SELECT * FROM accounts at C:\\src\\x.ts:1'));
    expect(m).toMatchObject({ status: 500, unexpected: true });
    expect(JSON.stringify(m.body)).not.toMatch(/SELECT|x\.ts|at /);
  });
});

describe('AllExceptionsFilter', () => {
  const hostFor = (res: Partial<Response>): ArgumentsHost =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => ({ method: 'GET', path: '/api/x' }), getResponse: () => res }),
    }) as unknown as ArgumentsHost;

  it('ghi status, header Retry-After và phong bì JSON', () => {
    const json = vi.fn();
    const res: Partial<Response> = { headersSent: false, setHeader: vi.fn(), status: vi.fn(() => ({ json })) as never };
    new AllExceptionsFilter().catch(AppError.rateLimited(7), hostFor(res));
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '7');
    expect(res.status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
  });

  it('không ghi gì khi header đã gửi', () => {
    const res: Partial<Response> = { headersSent: true, setHeader: vi.fn(), status: vi.fn() as never };
    new AllExceptionsFilter().catch(new AppError('NOT_FOUND'), hostFor(res));
    expect(res.status).not.toHaveBeenCalled();
  });
});
