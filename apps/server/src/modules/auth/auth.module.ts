// AuthModule (ARCHITECTURE.md mục 5): register, login, refresh (xoay vòng + phát hiện dùng lại), logout, me,
// forgot/reset; khoá tạm đăng nhập; phát `SessionRevoked` qua DomainEventBus.
// Export JwtAuthGuard, RolesGuard và AccessTokenVerifier: module khác `imports: [AuthModule]` rồi dùng
// `@UseGuards(JwtAuthGuard)` + `@CurrentAuth()`; gateway (M3) dùng AccessTokenVerifier cho handshake và kiểm thu hồi
// bằng PendingRevocations + key Redis `auth:revoked:sid` giống JwtAuthGuard.
import { Module } from '@nestjs/common';
import { EventsModule } from '../../common/events/events.module';
import { AccessTokenVerifier } from '../../common/guards/access-token-verifier';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PendingRevocations } from '../../common/guards/pending-revocations';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AccountModule } from '../account/account.module';
import { ServerStatusModule } from '../server-status/server-status.module';
import { AccessTokenIssuer } from './access-token-issuer';
import { AuthController } from './auth.controller';
import { AuthSessionService } from './auth-session.service';
import { DummyPasswordHash } from './dummy-password';
import { LoginLockoutService } from './login-lockout.service';
import { LoginService } from './login.service';
import { OriginGuard } from './origin.guard';
import { PasswordResetController } from './password-reset.controller';
import { PasswordResetService } from './password-reset.service';
import { RegisterService } from './register.service';
import { RevokedKeyOutbox } from './revoked-key-outbox.service';
import { SessionRevoker } from './session-revoker.service';

@Module({
  imports: [EventsModule, AccountModule, ServerStatusModule],
  controllers: [AuthController, PasswordResetController],
  providers: [
    AccessTokenVerifier,
    AccessTokenIssuer,
    PendingRevocations,
    JwtAuthGuard,
    RolesGuard,
    OriginGuard,
    DummyPasswordHash,
    LoginLockoutService,
    RevokedKeyOutbox,
    SessionRevoker,
    AuthSessionService,
    RegisterService,
    LoginService,
    PasswordResetService,
  ],
  exports: [AccessTokenVerifier, PendingRevocations, JwtAuthGuard, RolesGuard, SessionRevoker],
})
export class AuthModule {}
