// Barrel của modules/auth (hợp đồng C2): module khác chỉ import từ đây.
export {
  type AccessTokenCheck,
  AccessTokenVerifier,
  type AuthContext,
  CurrentAuth,
  JwtAuthGuard,
  type PendingRevocation,
  PendingRevocations,
  revokedSessionKey,
  revokedSessionTtlSec,
  Roles,
  RolesGuard,
} from '../../common/guards';
export { AuthModule } from './auth.module';
export { hashPassword, verifyPassword } from './password-hasher';
export { type RevokedSession, type RevokeReason, SessionRevoker } from './session-revoker.service';
