// Cấp access token JWT HS256 `{ sub: accountId, sid, role }`, sống ACCESS_TOKEN_TTL_SEC (900 s, D-12).
// Không lưu DB; client chỉ giữ trong RAM (A-48). Bên xác minh: common/guards/access-token-verifier.ts.
import type { AccountRole } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_TOKEN_ALGORITHM } from '../../common/guards/access-token-verifier';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';

export interface AccessTokenSubject {
  accountId: string;
  sid: string;
  role: AccountRole;
}

@Injectable()
export class AccessTokenIssuer {
  private readonly jwt: JwtService;

  constructor(@InjectConfig() config: AppConfig) {
    this.jwt = new JwtService({
      secret: config.JWT_ACCESS_SECRET,
      signOptions: { algorithm: ACCESS_TOKEN_ALGORITHM, expiresIn: config.ACCESS_TOKEN_TTL_SEC },
    });
  }

  issue(subject: AccessTokenSubject): string {
    return this.jwt.sign({ sub: subject.accountId, sid: subject.sid, role: subject.role });
  }
}
