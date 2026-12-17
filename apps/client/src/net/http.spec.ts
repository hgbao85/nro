import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, REQUEST_TIMEOUT_MS, sendRequest, toApiRequestError } from './http';
import { readTokenLifetimeMs } from './jwt';
import { createFakeFetch, deferred, fakeAccessToken, jsonResponse } from './testing/fake-fetch';

afterEach(() => {
  vi.useRealTimers();
});

describe('toApiRequestError — phong bì lỗi (PROTOCOL.md mục 10.1, 10.2)', () => {
  it('đọc mã, tên trường của details.fields và Retry-After', () => {
    const error = toApiRequestError({
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED', message: 'x', details: { fields: { password: ['quá ngắn'] } } } },
      retryAfterSec: null,
    });
    expect(error).toMatchObject({ code: 'VALIDATION_FAILED', status: 400, fields: { password: ['quá ngắn'] } });
    expect(
      toApiRequestError({
        status: 429,
        body: { error: { code: 'TOO_MANY_ATTEMPTS', message: '' } },
        retryAfterSec: 900,
      }),
    ).toMatchObject({ code: 'TOO_MANY_ATTEMPTS', retryAfterSec: 900 });
  });

  it('không có phong bì: 5xx (proxy không tới server) → NETWORK, 4xx → BAD_RESPONSE; mã lạ không được tin', () => {
    expect(toApiRequestError({ status: 500, body: null, retryAfterSec: null }).code).toBe('NETWORK');
    expect(toApiRequestError({ status: 418, body: 'teapot', retryAfterSec: null }).code).toBe('BAD_RESPONSE');
    expect(toApiRequestError({ status: 400, body: { error: { code: 'HACKED' } }, retryAfterSec: null }).code).toBe(
      'BAD_RESPONSE',
    );
  });
});

describe('sendRequest', () => {
  it('gửi JSON, cookie, Bearer khi có token; đọc Retry-After', async () => {
    const { fetchFn, requests } = createFakeFetch(() => jsonResponse(429, {}, { 'retry-after': '12' }));
    const res = await sendRequest(fetchFn, { method: 'POST', path: '/api/x', body: { a: 1 }, token: 'tok' });
    expect(res).toMatchObject({ status: 429, retryAfterSec: 12 });
    expect(requests[0]).toMatchObject({
      path: '/api/x',
      method: 'POST',
      body: { a: 1 },
      credentials: 'include',
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json' },
    });
  });

  it('fetch ném lỗi → ApiRequestError NETWORK, status 0', async () => {
    const { fetchFn } = createFakeFetch(() => Promise.reject(new TypeError('offline')));
    const error = await sendRequest(fetchFn, { method: 'GET', path: '/api/x' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ code: 'NETWORK', status: 0 });
  });

  it('204 → body null', async () => {
    const { fetchFn } = createFakeFetch(() => jsonResponse(204, null));
    expect((await sendRequest(fetchFn, { method: 'POST', path: '/api/auth/logout' })).body).toBeNull();
  });

  it('mặc định huỷ request sau REQUEST_TIMEOUT_MS → ApiRequestError NETWORK', async () => {
    vi.useFakeTimers();
    const late = deferred<Response>();
    const { fetchFn, requests } = createFakeFetch(() => late.promise);
    const pending = sendRequest(fetchFn, { method: 'GET', path: '/api/x' }).catch((e: unknown) => e);
    expect(requests[0]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    expect(requests[0]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ code: 'NETWORK', status: 0 });
    expect(requests[0]?.signal?.aborted).toBe(true);
    late.resolve(jsonResponse(200, { ok: true })); // phản hồi tới sau khi đã huỷ: bị bỏ
  });

  it('timeoutMs = null: không gắn tín hiệu huỷ; phản hồi tới sau 81 s vẫn được đọc (QA-P1-14)', async () => {
    vi.useFakeTimers();
    const late = deferred<Response>();
    const { fetchFn, requests } = createFakeFetch(() => late.promise);
    let settled = false;
    const pending = sendRequest(fetchFn, { method: 'POST', path: '/api/auth/refresh' }, null).finally(() => {
      settled = true;
    });
    expect(requests[0]?.signal).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(81_000);
    expect(settled).toBe(false);
    late.resolve(jsonResponse(200, { accessToken: 'tok' }));
    expect(await pending).toMatchObject({ status: 200, body: { accessToken: 'tok' } });
  });
});

describe('readTokenLifetimeMs', () => {
  it('tính theo exp − iat, không phụ thuộc đồng hồ máy', () => {
    expect(readTokenLifetimeMs(fakeAccessToken('a', 900))).toBe(900_000);
    expect(readTokenLifetimeMs('không-phải-jwt')).toBeNull();
    expect(readTokenLifetimeMs('a.%%%.b')).toBeNull();
  });
});
