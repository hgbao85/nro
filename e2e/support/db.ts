// Đặt vị trí nhân vật thẳng trong DB test trước khi vào game (T4): spec cần đứng sát portal, sát hố hoặc ở vùng
// riêng của map để không lọt vào AOI của nhân vật thuộc spec khác chạy song song. Chỉ dùng cho nhân vật đang OFFLINE:
// nhân vật online có entity trong RAM của server, ghi DB lúc đó sẽ bị autosave ghi đè và sai luật server authoritative.
// Server đọc lại vị trí khi handshake (DATABASE.md mục 11.4) và vẫn tự kiểm biên/ô rắn (resolveLoadPosition).
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../../packages/shared/src/map/map-registry';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Code server là CommonJS và `@prisma/client` chỉ là dependency của @dw/server: nạp qua require tính từ
// apps/server/package.json để dùng đúng bản Prisma Client đã sinh của server. Guard phải nạp ĐẦU TIÊN: chặn Prisma tự
// nạp apps/server/.env vào env của tiến trình Playwright (AR-21), giống e2e/global-setup.ts.
const requireFromServer = createRequire(path.join(REPO_ROOT, 'apps', 'server', 'package.json'));
const guard = requireFromServer(
  './src/infra/prisma/prisma-dotenv-guard',
) as typeof import('../../apps/server/src/infra/prisma/prisma-dotenv-guard');
const targetsModule = requireFromServer(
  './test/support/test-targets',
) as typeof import('../../apps/server/test/support/test-targets');

export type DbFacing = 'LEFT' | 'RIGHT';

export interface CharacterPlacement {
  mapId: MapId;
  /** Toạ độ thế giới của gốc nhân vật = giữa đáy chân (px). */
  x: number;
  y: number;
  facing?: DbFacing;
}

/** Phần tối thiểu của Prisma Client mà helper dùng (kiểu đầy đủ chỉ resolve được từ apps/server). */
interface PlacementClient {
  character: {
    updateMany(args: {
      where: { id: string; deletedAt: null };
      data: { mapId: string; posX: number; posY: number; facing: DbFacing };
    }): Promise<{ count: number }>;
  };
  $disconnect(): Promise<void>;
}

interface PrismaModule {
  PrismaClient: new (options: { datasourceUrl: string }) => PlacementClient;
}

let client: PlacementClient | null = null;

function placementClient(): PlacementClient {
  if (client !== null) return client;
  const targets = targetsModule.resolveTestTargets();
  targetsModule.assertTestDatabaseUrl(targets.databaseUrl); // chỉ DB *_test, không bao giờ DB dev
  const prisma = requireFromServer('@prisma/client') as PrismaModule;
  client = guard.withPrismaEnvGuard(() => new prisma.PrismaClient({ datasourceUrl: targets.databaseUrl }));
  return client;
}

/**
 * Ghi `map_id`, `pos_x`, `pos_y`, `facing` của nhân vật (chưa xoá) trong DB test. Gọi TRƯỚC khi bấm `char-play`.
 * Không có dòng nào được ghi (id sai hoặc nhân vật đã xoá) → ném lỗi.
 */
export async function placeCharacter(characterId: string, place: CharacterPlacement): Promise<void> {
  const result = await placementClient().character.updateMany({
    where: { id: characterId, deletedAt: null },
    data: { mapId: place.mapId, posX: place.x, posY: place.y, facing: place.facing ?? 'RIGHT' },
  });
  if (result.count !== 1) {
    throw new Error(`placeCharacter: không tìm thấy nhân vật ${characterId} trong DB test`);
  }
}

/** Đóng kết nối Prisma của worker (gọi ở `test.afterAll` nếu spec muốn nhả sớm; tiến trình worker thoát cũng nhả). */
export async function disconnectPlacementClient(): Promise<void> {
  const current = client;
  client = null;
  if (current !== null) await current.$disconnect();
}
