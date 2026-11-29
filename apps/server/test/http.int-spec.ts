// P1-14: bootstrap HTTP — giới hạn body 16 KB (413), JSON hỏng (400), phong bì lỗi, CORS (D-06), helmet,
// ZodValidationPipe (PROTOCOL.md mục 10.1–10.2, TC-P1-SEC-04, TC-P1-SEC-06).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROBE_INTERNAL_DETAIL, ProbeModule } from './support/probe.module';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';

describe('HTTP bootstrap', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    await resetTestData();
    t = await createTestApp({}, [ProbeModule]);
  });
  afterAll(async () => {
    await t.close();
  });

  it('body JSON 1 MB → 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await http()
      .post('/api/probe/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ name: 'x'.repeat(1024 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: { code: 'PAYLOAD_TOO_LARGE', message: expect.any(String) } });
  });

  it('body 16 KB + 1 byte → 413; vừa 16 KB thì qua body-parser', async () => {
    const make = (size: number): string => {
      // acceptTerms hợp lệ để lỗi zod duy nhất là `name` quá dài (lỗi ở acceptTerms sẽ ra TERMS_NOT_ACCEPTED, PROTOCOL.md mục 10.2)
      const shell = JSON.stringify({ name: '', acceptTerms: true });
      return JSON.stringify({ name: 'y'.repeat(size - shell.length), acceptTerms: true });
    };
    const over = await http()
      .post('/api/probe/echo')
      .set('Content-Type', 'application/json')
      .send(make(16 * 1024 + 1));
    expect(over.status).toBe(413);
    const fits = await http()
      .post('/api/probe/echo')
      .set('Content-Type', 'application/json')
      .send(make(16 * 1024));
    expect(fits.status).toBe(400); // tới được zod (name quá 20 ký tự), không phải 413
    expect((fits.body as { error: { code: string } }).error.code).toBe('VALIDATION_FAILED');
  });

  it('JSON hỏng → 400 INVALID_JSON', async () => {
    const res = await http().post('/api/probe/echo').set('Content-Type', 'application/json').send('{"name": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'INVALID_JSON', message: expect.any(String) } });
  });

  it('ZodValidationPipe: khoá thừa → VALIDATION_FAILED kèm details.fields; acceptTerms sai → TERMS_NOT_ACCEPTED', async () => {
    const extra = await http().post('/api/probe/echo').send({ name: 'abc', acceptTerms: true, role: 'ADMIN' });
    expect(extra.status).toBe(400);
    expect(extra.body).toMatchObject({
      error: { code: 'VALIDATION_FAILED', details: { fields: { _root: expect.any(Array) } } },
    });
    const terms = await http().post('/api/probe/echo').send({ name: 'abc', acceptTerms: false });
    expect(terms.status).toBe(400);
    expect(terms.body).toMatchObject({
      error: { code: 'TERMS_NOT_ACCEPTED', details: { fields: { acceptTerms: expect.any(Array) } } },
    });
    const ok = await http().post('/api/probe/echo').send({ name: 'abc', acceptTerms: true });
    expect(ok.status).toBe(201);
    expect(ok.body).toEqual({ name: 'abc', acceptTerms: true });
  });

  it('route lạ → 404 NOT_FOUND; AppError giữ mã; lỗi lạ → 500 INTERNAL không lộ chi tiết', async () => {
    const missing = await http().get('/api/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
    const known = await http().get('/api/probe/app-error');
    expect(known.status).toBe(404);
    expect((known.body as { error: { code: string } }).error.code).toBe('CHARACTER_NOT_FOUND');
    const boom = await http().get('/api/probe/boom');
    expect(boom.status).toBe(500);
    expect(boom.body).toEqual({ error: { code: 'INTERNAL', message: expect.any(String) } });
    expect(boom.text).not.toContain('SELECT');
    expect(boom.text).not.toContain(PROBE_INTERNAL_DETAIL);
  });

  it('CORS chỉ cho origin trong CORS_ORIGINS, có credentials (D-06)', async () => {
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      const res = await http()
        .options('/api/probe/plain')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'GET');
      expect(res.headers['access-control-allow-origin']).toBe(origin);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      expect(res.headers['access-control-allow-methods']).toBe('GET,POST,DELETE');
      expect(res.headers['access-control-allow-headers']).toBe('Content-Type,Authorization');
      expect(res.headers['access-control-max-age']).toBe('600');
    }
    const simple = await http().get('/api/probe/plain').set('Origin', 'http://localhost:5173');
    expect(simple.headers['access-control-expose-headers']).toBe('Retry-After'); // PROTOCOL.md mục 11.5
    const evil = await http().get('/api/probe/plain').set('Origin', 'http://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('helmet bật, không có X-Powered-By', async () => {
    const res = await http().get('/api/probe/plain');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
