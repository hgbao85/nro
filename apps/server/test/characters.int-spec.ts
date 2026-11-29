// P1-23: GET/POST/DELETE /api/characters (PROTOCOL.md mục 10.5; DATABASE.md mục 4.2, 11.5; D-15, D-40, D-42).
// NT1-13, NT1-14, NT1-15 phần server; TC-P1-CHAR-01, 03..08, 10, 11, 13..16.
import type { ApiError, CharacterListResponse, CharacterSummary, Race } from '@dw/shared';
import { RACES } from '@dw/shared';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DomainEventBus } from '../src/common/events';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { starterSpawn } from '../src/modules/character';
import { createTestPlayer, listASampleName, type TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const SUMMARY_KEYS = ['appearance', 'createdAt', 'id', 'level', 'mapId', 'name', 'race'];
const RELAXED = { RL_CHAR_CREATE_PER_HOUR: '1000', RL_CHAR_DELETE_PER_HOUR: '1000', RL_API_PER_MIN_PER_IP: '100000' };
type Gender = 'MALE' | 'FEMALE';
const look = (gender: Gender = 'MALE') => ({ gender, hairStyle: 1, hairColor: 2, outfitColor: 0 });
const code = (res: request.Response): string => (res.body as ApiError).error.code;

let t: TestApp;
let prisma: PrismaService;
const http = () => request(t.app.getHttpServer());
const player = () => createTestPlayer(prisma, t.config);
const create = (p: TestPlayer, name: string, race: Race = 'HUMAN', appearance: object = look()) =>
  http().post('/api/characters').set('Authorization', p.bearer).send({ name, race, appearance });
const remove = (p: TestPlayer, id: string, body: object) =>
  http().delete(`/api/characters/${id}`).set('Authorization', p.bearer).send(body);
const aliveCount = (accountId: string) => prisma.character.count({ where: { accountId, deletedAt: null } });

beforeAll(async () => {
  await resetTestData();
  t = await createTestApp(RELAXED);
  prisma = t.app.get(PrismaService);
});
afterAll(async () => {
  await t?.close();
});

describe('xác thực', () => {
  it('thiếu Bearer → 401 AUTH_INVALID ở mọi route; sid đã thu hồi → 401', async () => {
    for (const res of [await http().get('/api/characters'), await http().post('/api/characters').send({})]) {
      expect(res.status).toBe(401);
      expect(code(res)).toBe('AUTH_INVALID');
    }
    const p = await player();
    const redis = new Redis(resolveTestTargets().redisUrl);
    await redis.set(`auth:revoked:sid:${p.sid}`, '1', 'EX', 60);
    redis.disconnect();
    expect(code(await http().get('/api/characters').set('Authorization', p.bearer))).toBe('AUTH_INVALID');
  });
});

describe('tạo nhân vật: chỉ số, vị trí, giới tính (NT1-15)', () => {
  it.each([
    ['HUMAN', 'Nhân_Nam', 'Nhân_Nữ'],
    ['SPIRIT', 'Linh_Nam', 'Linh_Nữ'],
    ['BLOOD', 'Huyết_Nam', 'Huyết_Nữ'],
  ] as const)('%s nam và nữ: chỉ số cấp 1 khớp races.ts, như nhau; ở spawn default', async (race, male, female) => {
    const p = await player();
    const spawn = starterSpawn();
    for (const [name, gender] of [
      [male, 'MALE'],
      [female, 'FEMALE'],
    ] as const) {
      const res = await create(p, name, race, look(gender));
      expect(res.status).toBe(201);
      const c = (res.body as { character: CharacterSummary }).character;
      expect(Object.keys(res.body as object)).toEqual(['character']);
      expect(Object.keys(c).sort()).toEqual(SUMMARY_KEYS);
      expect(c).toMatchObject({ name, race, level: 1, mapId: 'dawn_village', appearance: look(gender) });
      const row = await prisma.character.findUniqueOrThrow({ where: { id: c.id } });
      const base = RACES[race].baseStats;
      expect([row.hp, row.ki, row.level, row.exp, row.gold]).toEqual([base.hp, base.ki, 1, 0n, 0n]);
      expect([row.posX, row.posY, row.facing]).toEqual([spawn.x, spawn.y, spawn.facing]);
      expect(row.appearance).toEqual({ v: 1, ...look(gender) });
    }
  });

  it.each([
    ['trường thừa (chỉ số/vị trí)', { name: 'Thừa_Trường', race: 'HUMAN', appearance: look(), hp: 9999 }],
    ['level/gold/x/y/mapId', { name: 'Thừa_Hai', race: 'HUMAN', appearance: look(), level: 50, x: 1, mapId: 'a' }],
    ['race sai', { name: 'Sai_Tộc', race: 'ABC', appearance: look() }],
    ['hairStyle 4', { name: 'Sai_Tóc', race: 'HUMAN', appearance: { ...look(), hairStyle: 4 } }],
    ['hairColor -1', { name: 'Sai_Màu', race: 'HUMAN', appearance: { ...look(), hairColor: -1 } }],
    ['outfitColor 3', { name: 'Sai_Áo', race: 'HUMAN', appearance: { ...look(), outfitColor: 3 } }],
    ['thiếu gender', { name: 'Thiếu_Giới', race: 'HUMAN', appearance: { hairStyle: 0, hairColor: 0, outfitColor: 0 } }],
    ['gender OTHER', { name: 'Giới_Lạ', race: 'HUMAN', appearance: { ...look(), gender: 'OTHER' } }],
    ['gender chữ thường', { name: 'Giới_Thường', race: 'HUMAN', appearance: { ...look(), gender: 'male' } }],
    ['gender số', { name: 'Giới_Số', race: 'HUMAN', appearance: { ...look(), gender: 0 } }],
    ['tên không phải chuỗi', { name: 12345, race: 'HUMAN', appearance: look() }],
    ['name thô > 64 code unit', { name: 'a'.repeat(65), race: 'HUMAN', appearance: look() }],
  ])('%s → 400 VALIDATION_FAILED, không tạo bản ghi', async (_label, body) => {
    const p = await player();
    const res = await http().post('/api/characters').set('Authorization', p.bearer).send(body);
    expect(res.status).toBe(400);
    expect(code(res)).toBe('VALIDATION_FAILED');
    expect(await aliveCount(p.accountId)).toBe(0);
  });
});

describe('luật tên và tên cấm (NT1-13, D-15, D-42)', () => {
  const invalid = ['ab', 'a'.repeat(17), 'Lá Xanh', 'Мир', 'x²y', '<img src=x onerror=alert(1)>', "' OR 1=1--"];
  const invalidMore = ['{{7*7}}', 'Ｆｕｌｌ', 'a​bc', 'abc😀', 'İlk'];
  it.each([...invalid, ...invalidMore])('%s → 400 NAME_INVALID', async (name) => {
    const res = await create(await player(), name);
    expect([res.status, code(res)]).toEqual([400, 'NAME_INVALID']);
  });

  it.each(['G_M', 'Àdmin', 'Ad_min', 'NULL', 'Bot001', 'bot123', 'Bot_001', 'Moderator', 'DragonWorld'])(
    '%s → 400 NAME_RESERVED',
    async (name) => {
      const res = await create(await player(), name);
      expect([res.status, code(res)]).toEqual([400, 'NAME_RESERVED']);
    },
  );

  it('tên chứa từ Danh sách A (dựng lúc chạy) → 400 NAME_RESERVED', async () => {
    const res = await create(await player(), listASampleName());
    expect([res.status, code(res)]).toEqual([400, 'NAME_RESERVED']);
  });

  it('Lá_Xanh, Admin2, Botanist hợp lệ; khoảng trắng hai đầu bị trim; NFD lưu thành NFC', async () => {
    const p = await player();
    for (const name of ['Lá_Xanh', 'Admin2', 'Botanist']) expect((await create(p, name)).status).toBe(201);
    const q = await player();
    const trimmed = await create(q, '  Gọn_Gàng \t');
    expect((trimmed.body as { character: CharacterSummary }).character.name).toBe('Gọn_Gàng');
    const nfd = await create(q, 'Hoàng_Kim');
    expect((nfd.body as { character: CharacterSummary }).character.name).toBe('Hoàng_Kim');
    const row = await prisma.character.findFirstOrThrow({ where: { accountId: q.accountId, name: 'Hoàng_Kim' } });
    expect(row.nameNormalized).toBe('hoàng_kim');
  });

  it('trùng tên khác tài khoản, khác hoa thường, NFC/NFD → 409 NAME_TAKEN', async () => {
    expect((await create(await player(), 'Mây_Bạc')).status).toBe(201);
    for (const dup of ['Mây_Bạc', 'MÂY_BẠC', 'mây_bạc']) {
      const res = await create(await player(), dup);
      expect([res.status, code(res)]).toEqual([409, 'NAME_TAKEN']);
    }
  });

  it('10 request song song cùng tên từ 10 tài khoản → đúng 1 thành công', async () => {
    const players = await Promise.all(Array.from({ length: 10 }, () => player()));
    const results = await Promise.all(players.map((p) => create(p, 'Song_Song')));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409 && code(r) === 'NAME_TAKEN')).toHaveLength(9);
    expect(await prisma.character.count({ where: { nameNormalized: 'song_song' } })).toBe(1);
  });
});

describe('giới hạn, danh sách, xoá mềm, IDOR (NT1-14)', () => {
  it('tối đa 3: thứ 4 → 409 CHARACTER_LIMIT; 10 request song song khi đang có 2 → đúng 1 thành công', async () => {
    const p = await player();
    for (const name of ['Một_A', 'Hai_A', 'Ba_A']) expect((await create(p, name)).status).toBe(201);
    const fourth = await create(p, 'Bốn_A');
    expect([fourth.status, code(fourth)]).toEqual([409, 'CHARACTER_LIMIT']);

    const q = await player();
    for (const name of ['Một_B', 'Hai_B']) expect((await create(q, name)).status).toBe(201);
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => create(q, `Đua_${i}`)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409 && code(r) === 'CHARACTER_LIMIT')).toHaveLength(9);
    expect(await aliveCount(q.accountId)).toBe(3);
  });

  it('GET: chỉ nhân vật còn sống của mình, createdAt tăng dần, kèm maxCharacters', async () => {
    const [p, other] = [await player(), await player()];
    expect((await create(other, 'Người_Khác')).status).toBe(201);
    const empty = await http().get('/api/characters').set('Authorization', p.bearer);
    expect(empty.body).toEqual({ characters: [], maxCharacters: 3 });
    for (const name of ['Đầu_Tiên', 'Thứ_Hai', 'Thứ_Ba']) await create(p, name);
    const list = (await http().get('/api/characters').set('Authorization', p.bearer)).body as CharacterListResponse;
    expect(list.characters.map((c) => c.name)).toEqual(['Đầu_Tiên', 'Thứ_Hai', 'Thứ_Ba']);
    for (const c of list.characters) expect(Object.keys(c).sort()).toEqual(SUMMARY_KEYS);
  });

  it('xoá: confirmName sai → 400; đúng → 204, giải phóng tên ngay, audit, phát CharacterDeleted', async () => {
    const p = await player();
    const id = ((await create(p, 'Xoá_Tôi')).body as { character: CharacterSummary }).character.id;
    const events: unknown[] = [];
    const off = t.app.get(DomainEventBus).subscribe('CharacterDeleted', (e) => events.push(e));
    for (const confirmName of ['xoá_tôi', 'Xoa_Toi']) {
      const res = await remove(p, id, { confirmName });
      expect([res.status, code(res)]).toEqual([400, 'CONFIRM_NAME_MISMATCH']);
    }
    expect(events).toEqual([]);
    const ok = await remove(p, id, { confirmName: '  Xoá_Tôi ' }); // NFD + khoảng trắng → khớp sau NFC + trim
    expect(ok.status).toBe(204);
    expect(ok.text).toBe('');
    off();
    expect(events).toEqual([{ type: 'CharacterDeleted', accountId: p.accountId, characterId: id }]);
    const row = await prisma.character.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    expect([row.nameNormalized, row.name, row.version]).toEqual([null, 'Xoá_Tôi', 1]);
    expect(
      ((await http().get('/api/characters').set('Authorization', p.bearer)).body as CharacterListResponse).characters,
    ).toEqual([]);
    expect(code(await remove(p, id, { confirmName: 'Xoá_Tôi' }))).toBe('CHARACTER_NOT_FOUND');
    expect((await create(await player(), 'Xoá_Tôi')).status).toBe(201); // tên đã được giải phóng
    await t.app.get(AuditService).flush();
    const actions = await prisma.auditLog.findMany({ where: { characterId: id }, orderBy: { id: 'asc' } });
    expect(actions.map((a) => a.action)).toEqual(['character.create', 'character.delete']);
  });

  it('IDOR: tài khoản khác xoá id của mình → 404 giống hệt id không tồn tại; id sai dạng/thiếu body → 400', async () => {
    const [owner, attacker] = [await player(), await player()];
    const id = ((await create(owner, 'Chủ_Nhân')).body as { character: CharacterSummary }).character.id;
    const foreign = await remove(attacker, id, { confirmName: 'Chủ_Nhân' });
    const missing = await remove(attacker, '6f1c0000-0000-4000-8000-00000000dead', { confirmName: 'Chủ_Nhân' });
    expect([foreign.status, foreign.body]).toEqual([404, missing.body]);
    expect(code(foreign)).toBe('CHARACTER_NOT_FOUND');
    expect(await aliveCount(owner.accountId)).toBe(1);
    expect(code(await remove(owner, 'not-a-uuid', { confirmName: 'x' }))).toBe('VALIDATION_FAILED');
    const noBody = await http().delete(`/api/characters/${id}`).set('Authorization', owner.bearer);
    expect([noBody.status, code(noBody)]).toEqual([400, 'VALIDATION_FAILED']);
  });
});

describe('cấu hình từ env (TC-P1-CHAR-13, CHAR-16)', () => {
  it('MAX_CHARACTERS_PER_ACCOUNT=2 → maxCharacters 2, thứ 3 → 409; RL 2/giờ → lần 3 → 429 + Retry-After', async () => {
    const env = { MAX_CHARACTERS_PER_ACCOUNT: '2', RL_CHAR_CREATE_PER_HOUR: '3', RL_CHAR_DELETE_PER_HOUR: '2' };
    const app = await createTestApp(env);
    try {
      const p = await createTestPlayer(app.app.get(PrismaService), app.config);
      const post = (name: string) =>
        request(app.app.getHttpServer())
          .post('/api/characters')
          .set('Authorization', p.bearer)
          .send({ name, race: 'SPIRIT', appearance: look('FEMALE') });
      const list = await request(app.app.getHttpServer()).get('/api/characters').set('Authorization', p.bearer);
      expect((list.body as CharacterListResponse).maxCharacters).toBe(2);
      expect((await post('Giới_Một')).status).toBe(201);
      expect((await post('Giới_Hai')).status).toBe(201);
      expect(code(await post('Giới_Ba'))).toBe('CHARACTER_LIMIT');
      const limited = await post('Giới_Bốn');
      expect([limited.status, code(limited)]).toEqual([429, 'RATE_LIMITED']);
      expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      const del = () =>
        request(app.app.getHttpServer())
          .delete('/api/characters/6f1c0000-0000-4000-8000-00000000beef')
          .set('Authorization', p.bearer)
          .send({ confirmName: 'x' });
      expect(code(await del())).toBe('CHARACTER_NOT_FOUND');
      expect(code(await del())).toBe('CHARACTER_NOT_FOUND');
      expect(code(await del())).toBe('RATE_LIMITED');
    } finally {
      await app.close();
    }
  });
});
