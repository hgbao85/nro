// Bước 5–7 của handshake (PROTOCOL.md mục 2.2): kiểm kết quả một truy vấn tài khoản + nhân vật theo đúng thứ tự mã lỗi,
// rồi đặt vị trí nạp (vị trí hỏng → spawn mặc định, ARCHITECTURE.md mục 12 luật 4; log `character.position_reset`).
// Dùng cho lần đọc đầu và lần đọc lại sau khi chờ bản lưu đang chờ (S6.1 bước 1).
import type { AccountRole } from '@dw/shared';
import type { Logger } from '@nestjs/common';
import { type CharacterPlayRow, type PlayLoad, toWireFacing } from '../character';
import type { MapService, ResolvedPosition } from '../map';
import { HandshakeRejection } from './handshake-rejection';

export interface CheckedPlayLoad {
  row: CharacterPlayRow;
  /** Role đọc từ DB (không tin claim JWT, D-14). */
  role: AccountRole;
}

/** account null → AUTH_INVALID; BANNED → ACCOUNT_BANNED; bảo trì mà không phải ADMIN → MAINTENANCE; không có nhân vật → CHARACTER_NOT_FOUND. */
export function checkPlayLoad(load: PlayLoad, maintenanceMode: boolean): CheckedPlayLoad {
  const { account, character } = load;
  if (account === null) throw new HandshakeRejection('AUTH_INVALID');
  if (account.status === 'BANNED') throw new HandshakeRejection('ACCOUNT_BANNED');
  if (maintenanceMode && account.role !== 'ADMIN') throw new HandshakeRejection('MAINTENANCE');
  if (character === null) throw new HandshakeRejection('CHARACTER_NOT_FOUND');
  return { row: character, role: account.role };
}

export function resolveRowPosition(
  maps: Pick<MapService, 'resolveLoadPosition'>,
  row: CharacterPlayRow,
  logger: Pick<Logger, 'warn'>,
): ResolvedPosition {
  const position = maps.resolveLoadPosition({
    mapId: row.mapId,
    x: row.posX,
    y: row.posY,
    facing: toWireFacing(row.facing),
  });
  if (position.reset !== null) {
    logger.warn({
      msg: 'character.position_reset',
      characterId: row.id,
      mapId: row.mapId,
      x: row.posX,
      y: row.posY,
      reason: position.reset,
    });
  }
  return position;
}
