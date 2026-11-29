// Domain event nội bộ tiến trình (A-113, AR-06): module phát (auth, character) không import module nhận (session),
// nên đồ thị phụ thuộc không có vòng (ARCHITECTURE.md mục 5, đường nét đứt "DomainEventBus: SessionRevoked").

/** Lý do thu hồi gửi kèm `SessionRevoked`; gateway (M3) kick socket của từng `sid` bằng `kicked SESSION_REVOKED` (D-30). */
export type SessionRevokedReason = 'LOGOUT' | 'PASSWORD_RESET' | 'TOKEN_REUSE' | 'LOGOUT_ALL';

export type DomainEvent =
  | { type: 'SessionRevoked'; sids: string[]; reason: SessionRevokedReason }
  | { type: 'CharacterDeleted'; accountId: string; characterId: string }
  | { type: 'AccountBanned'; accountId: string };

export type DomainEventType = DomainEvent['type'];

export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { type: T }>;

export type DomainEventHandler<T extends DomainEventType> = (event: DomainEventOf<T>) => void;
