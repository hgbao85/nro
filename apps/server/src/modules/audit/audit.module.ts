import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

/** Global: auth, character, session, dev-tools đều ghi audit (ARCHITECTURE.md mục 14). */
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
