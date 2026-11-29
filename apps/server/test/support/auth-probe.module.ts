// Route thử cho hợp đồng C2 (JwtAuthGuard + RolesGuard + @CurrentAuth) — chỉ dùng trong integration test,
// nằm dưới /api/auth-probe. Module import AuthModule giống cách module nghiệp vụ khác dùng guard.
import { Controller, Get, Module, UseGuards } from '@nestjs/common';
import { type AuthContext, AuthModule, CurrentAuth, JwtAuthGuard, Roles } from '../../src/modules/auth';

@Controller('auth-probe')
@UseGuards(JwtAuthGuard)
class AuthProbeController {
  @Get('whoami')
  whoami(@CurrentAuth() auth: AuthContext): AuthContext {
    return auth;
  }

  @Get('admin')
  @Roles('ADMIN')
  admin(@CurrentAuth() auth: AuthContext): AuthContext {
    return auth;
  }
}

@Module({ imports: [AuthModule], controllers: [AuthProbeController] })
export class AuthProbeModule {}
