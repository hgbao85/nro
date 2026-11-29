// Trạng thái máy chủ cho màn đăng nhập và cho các module khác (ARCHITECTURE.md mục 5, `modules/server-status`):
// bảo trì là biến môi trường MAINTENANCE_MODE đọc một lần lúc khởi động (AppConfig bất biến) nên đổi giá trị phải
// restart (D-14, D-31); thông báo đọc từ bảng `announcements`; điều khoản đọc từ `server_settings['terms']`.
import type { PublicStatusResponse, TermsResponse } from '@dw/shared';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import {
  ANNOUNCEMENT_SELECT,
  buildPublicStatus,
  MAX_PUBLIC_ANNOUNCEMENTS,
  TERMS_SETTING_KEY,
  TermsSettingSchema,
  VISIBLE_ANNOUNCEMENTS_ORDER,
  visibleAnnouncementsWhere,
} from './public-status';

/** `server_settings['terms']` thiếu hoặc sai dạng: lỗi cấu hình (seed chưa chạy), trả 500 INTERNAL. */
export class TermsSettingMissingError extends Error {
  constructor(reason: 'missing' | 'invalid') {
    super(`server_settings['${TERMS_SETTING_KEY}'] ${reason === 'missing' ? 'chưa có' : 'sai định dạng'}`);
    this.name = 'TermsSettingMissingError';
  }
}

@Injectable()
export class ServerStatusService implements OnModuleInit {
  private readonly logger = new Logger('ServerStatusService');

  constructor(
    private readonly prisma: PrismaService,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    if (this.config.MAINTENANCE_MODE) this.logger.warn({ msg: 'maintenance.enabled' });
  }

  /** MAINTENANCE_MODE (D-14): chặn đăng ký, đăng nhập, refresh và kết nối game của mọi role trừ ADMIN. */
  isMaintenanceMode(): boolean {
    return this.config.MAINTENANCE_MODE;
  }

  async getPublicStatus(now: Date = new Date()): Promise<PublicStatusResponse> {
    const announcements = await this.prisma.announcement.findMany({
      where: visibleAnnouncementsWhere(now),
      orderBy: VISIBLE_ANNOUNCEMENTS_ORDER,
      take: MAX_PUBLIC_ANNOUNCEMENTS,
      select: ANNOUNCEMENT_SELECT,
    });
    return buildPublicStatus({
      maintenanceMode: this.config.MAINTENANCE_MODE,
      announcements,
      now,
      minClientVersion: this.config.MIN_CLIENT_VERSION,
    });
  }

  /** Điều khoản hiện hành `{ version, contentMarkdown }` (PROTOCOL.md mục 10.5). */
  async getTerms(): Promise<TermsResponse> {
    const row = await this.prisma.serverSetting.findUnique({
      where: { key: TERMS_SETTING_KEY },
      select: { value: true },
    });
    if (row === null) throw new TermsSettingMissingError('missing');
    const parsed = TermsSettingSchema.safeParse(row.value);
    if (!parsed.success) throw new TermsSettingMissingError('invalid');
    return { version: parsed.data.version, contentMarkdown: parsed.data.content };
  }

  /** Phiên bản điều khoản hiện hành; đăng ký so `termsVersion` với giá trị này (409 TERMS_OUTDATED). */
  async currentTermsVersion(): Promise<string> {
    return (await this.getTerms()).version;
  }
}
