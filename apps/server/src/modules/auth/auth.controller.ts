// REST /api/auth: register, login, refresh, logout, me (PROTOCOL.md mục 10.4–10.5). Controller mỏng: validate zod,
// lấy IP/user-agent, gọi service, đặt/xoá cookie `dw_rt`. Mọi lỗi là AppError → phong bì REST chuẩn.
import {
  type AuthResponse,
  LoginRequestSchema,
  type MeResponse,
  type RefreshResponse,
  RegisterRequestSchema,
} from '@dw/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error';
import { type AuthContext, CurrentAuth } from '../../common/guards/current-auth.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { toAccountDto } from '../account/account-dto';
import { AccountRepository } from '../account/account.repository';
import { AccessTokenIssuer } from './access-token-issuer';
import { AUTH_RATE_LIMITS } from './auth-rate-limits';
import { refreshCookieOptionsOf, sendAuthResult } from './auth-result';
import { AuthSessionService } from './auth-session.service';
import { type LoginInput, LoginService } from './login.service';
import { CheckOrigin } from './origin.guard';
import { clearRefreshCookie, readRefreshCookie, type RefreshCookieOptions } from './refresh-cookie';
import { type RegisterInput, RegisterService } from './register.service';
import { requestMetaOf } from './request-meta';

// Thứ tự decorator: @CheckOrigin ở TRÊN @RateLimit để guard rate limit chạy trước (PROTOCOL.md mục 10.5 bước 1).
@Controller('auth')
export class AuthController {
  private readonly cookie: RefreshCookieOptions;

  constructor(
    private readonly registerService: RegisterService,
    private readonly loginService: LoginService,
    private readonly sessions: AuthSessionService,
    private readonly tokens: AccessTokenIssuer,
    private readonly accounts: AccountRepository,
    @InjectConfig() config: AppConfig,
  ) {
    this.cookie = refreshCookieOptionsOf(config);
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @CheckOrigin('optional')
  @RateLimit(AUTH_RATE_LIMITS.register)
  async register(
    @Body(new ZodValidationPipe(RegisterRequestSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.registerService.register(body, requestMetaOf(req));
    return sendAuthResult(res, result, this.cookie);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @CheckOrigin('optional')
  @RateLimit(AUTH_RATE_LIMITS.login)
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.loginService.login(body, requestMetaOf(req));
    return sendAuthResult(res, result, this.cookie);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @CheckOrigin('required')
  @RateLimit(AUTH_RATE_LIMITS.refresh)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<RefreshResponse> {
    const rotated = await this.sessions.rotate(readRefreshCookie(req), requestMetaOf(req));
    if (!rotated.ok) {
      // 401 luôn kèm xoá cookie; 403 ACCOUNT_BANNED / 503 MAINTENANCE không Set-Cookie, token cũ vẫn dùng được (D-43).
      if (rotated.code === 'REFRESH_INVALID') clearRefreshCookie(res, this.cookie);
      throw new AppError(rotated.code);
    }
    const { account, session } = rotated;
    const accessToken = this.tokens.issue({ accountId: account.id, sid: session.sessionId, role: account.role });
    return sendAuthResult(res, { account, session, accessToken }, this.cookie);
  }

  /** Luôn 204 (idempotent, kể cả cookie thiếu/hỏng); Bearer nếu có không được dùng để chọn phiên. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CheckOrigin('required')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessions.logout(readRefreshCookie(req), requestMetaOf(req));
    clearRefreshCookie(res, this.cookie);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    const account = await this.accounts.findById(auth.accountId);
    if (account === null) throw new AppError('AUTH_INVALID');
    return { account: toAccountDto(account) };
  }
}
