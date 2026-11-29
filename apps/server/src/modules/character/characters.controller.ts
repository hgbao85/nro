// `GET/POST/DELETE /api/characters` (PROTOCOL.md mục 10.5; D-15). Mọi route cần Bearer: JwtAuthGuard đặt ở mức
// controller nên chạy trước RateLimitGuard của từng route (`key: 'account'` đọc `req.auth.accountId`).
// Rate limit (PROTOCOL.md mục 9): tạo 10/giờ/tài khoản, xoá 10/giờ/tài khoản; GET dùng lưới an toàn `api_ip`.
import {
  type CharacterListResponse,
  CharacterIdParamsSchema,
  type CreateCharacterRequest,
  CreateCharacterRequestSchema,
  type CreateCharacterResponse,
  type DeleteCharacterRequest,
  DeleteCharacterRequestSchema,
} from '@dw/shared';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AppRequest } from '../../common/http/app-request';
import { clientIp } from '../../common/http/client-ip';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { HOUR_MS } from '../../common/rate-limit/rate-limit.types';
import { type AuthContext, CurrentAuth, JwtAuthGuard } from '../auth';
import { CharacterService, type RequestMeta } from './character.service';

function requestMeta(req: AppRequest): RequestMeta {
  return { ip: clientIp(req), userAgent: req.get('user-agent') ?? null };
}

@Controller('characters')
@UseGuards(JwtAuthGuard)
export class CharactersController {
  constructor(private readonly characters: CharacterService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<CharacterListResponse> {
    return this.characters.list(auth.accountId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ scope: 'char_create_acc', limit: (c) => c.RL_CHAR_CREATE_PER_HOUR, windowMs: HOUR_MS, key: 'account' })
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(CreateCharacterRequestSchema)) body: CreateCharacterRequest,
    @Req() req: AppRequest,
  ): Promise<CreateCharacterResponse> {
    return { character: await this.characters.create(auth.accountId, body, requestMeta(req)) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit({ scope: 'char_delete_acc', limit: (c) => c.RL_CHAR_DELETE_PER_HOUR, windowMs: HOUR_MS, key: 'account' })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param(new ZodValidationPipe(CharacterIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(DeleteCharacterRequestSchema)) body: DeleteCharacterRequest,
    @Req() req: AppRequest,
  ): Promise<void> {
    await this.characters.remove(auth.accountId, params.id, body.confirmName, requestMeta(req));
  }
}
