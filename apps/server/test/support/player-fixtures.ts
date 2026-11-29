// Người chơi cho integration test của module nhân vật: tạo thẳng dòng `accounts` + `auth_sessions` rồi ký access token
// HS256 `{ sub, sid, role }` bằng JWT_ACCESS_SECRET (PROTOCOL.md mục 2.1, 10.1), không đi qua luồng đăng ký (đã có test
// riêng của auth) để test nhân vật không phụ thuộc rate limit đăng ký/đăng nhập.
// Kèm `listASampleName()`: dựng lúc chạy một tên nhân vật chứa một từ Danh sách A, đọc từ bảng LEGAL.md mục 2 giống
// cách máy quét (LEGAL.md mục 5), nên file test không chứa từ cấm dạng chữ rõ.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { type AccountRole, CHARACTER_NAME_REGEX, foldForReservedCheck } from '@dw/shared';
import { JwtService } from '@nestjs/jwt';
import { TERMS_VERSION } from '../../prisma/seed';
import type { AppConfig } from '../../src/infra/config/app-config';
import type { PrismaService } from '../../src/infra/prisma/prisma.service';

export interface TestPlayer {
  accountId: string;
  sid: string;
  username: string;
  /** Giá trị header `Authorization`. */
  bearer: string;
}

type FixturePrisma = Pick<PrismaService, 'account' | 'authSession'>;

let sequence = 0;

/** Tên đăng nhập duy nhất trong lượt test, đúng luật `[a-z0-9_]{4,20}`. */
export function uniqueUsername(prefix = 'p'): string {
  sequence += 1;
  return `${prefix}${sequence}_${randomBytes(3).toString('hex')}`.slice(0, 20);
}

export function signAccessToken(
  config: Pick<AppConfig, 'JWT_ACCESS_SECRET' | 'ACCESS_TOKEN_TTL_SEC'>,
  claims: { sub: string; sid: string; role: AccountRole },
  expiresInSec: number = config.ACCESS_TOKEN_TTL_SEC,
): string {
  const jwt = new JwtService({ secret: config.JWT_ACCESS_SECRET });
  return jwt.sign(claims, { algorithm: 'HS256', expiresIn: expiresInSec });
}

export async function createTestPlayer(
  prisma: FixturePrisma,
  config: Pick<AppConfig, 'JWT_ACCESS_SECRET' | 'ACCESS_TOKEN_TTL_SEC'>,
  role: AccountRole = 'PLAYER',
): Promise<TestPlayer> {
  const username = uniqueUsername();
  const account = await prisma.account.create({
    data: {
      username,
      usernameNormalized: username,
      email: `${username}@test.dragonworld.local`,
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dGVzdA$dGVzdA', // không dùng để đăng nhập
      role,
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: new Date(),
    },
    select: { id: true },
  });
  const sid = randomUUID();
  await prisma.authSession.create({
    data: {
      id: sid,
      accountId: account.id,
      refreshTokenHash: randomBytes(32).toString('hex'),
      rememberMe: false,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
    select: { id: true },
  });
  const token = signAccessToken(config, { sub: account.id, sid, role });
  return { accountId: account.id, sid, username, bearer: `Bearer ${token}` };
}

const LEGAL_PATH = path.resolve(__dirname, '..', '..', '..', '..', 'docs', 'LEGAL.md');

/** Ô của bảng Danh sách A (LEGAL.md mục 2): mọi đoạn `…` trong các dòng bảng của mục. */
function readListACells(): string[] {
  const legal = readFileSync(LEGAL_PATH, 'utf8').replace(/\r\n/g, '\n');
  const section = legal.split('\n## 2.')[1]?.split('\n## 3.')[0];
  if (section === undefined) throw new Error('Không tìm thấy mục 2 của LEGAL.md');
  const rows = section.split('\n').filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l));
  return rows.flatMap((r) => [...r.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ''));
}

/** Tên hợp lệ về bộ chữ/độ dài nhưng chứa một từ Danh sách A ở giữa (lớp 2 của D-42 → NAME_RESERVED). */
export function listASampleName(): string {
  for (const cell of readListACells()) {
    const term = foldForReservedCheck(cell);
    if (!/^[a-z0-9]+$/.test(term)) continue;
    const candidate = `Q${term.charAt(0).toUpperCase()}${term.slice(1)}_9`;
    if (CHARACTER_NAME_REGEX.test(candidate)) return candidate;
  }
  throw new Error('Không dựng được tên mẫu từ Danh sách A');
}
