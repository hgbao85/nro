import { Module } from '@nestjs/common';
import { AccountRepository } from './account.repository';

/** Tra cứu tài khoản, role, trạng thái ACTIVE/BANNED (ARCHITECTURE.md mục 5). PrismaModule là global. */
@Module({ providers: [AccountRepository], exports: [AccountRepository] })
export class AccountModule {}
