import { Controller, Get, Inject, Query } from '@nestjs/common';
import { aiUsageQuerySchema, type AiUsage, type AiUsageQuery } from '@sanvad/contracts';
import { AuditLog } from '@sanvad/server';
import { CurrentPrincipal, RequireRole, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { AiUsageQueryService } from './ai-usage.js';

@Controller('v1/admin')
@RequireRole('admin')
export class AdminController {
  constructor(
    @Inject(AiUsageQueryService) private readonly usage: AiUsageQueryService,
    @Inject(AuditLog) private readonly audit: AuditLog,
  ) {}

  @Get('ai-usage')
  async aiUsage(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(aiUsageQuerySchema)) { days }: AiUsageQuery,
  ): Promise<AiUsage> {
    await this.audit.record({
      action: 'admin.ai_usage_viewed',
      actorId: principal.userId,
      metadata: { days },
    });
    return this.usage.summarize(days);
  }
}
