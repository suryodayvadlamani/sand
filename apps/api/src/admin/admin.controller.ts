import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  aiUsageQuerySchema,
  aiUserUsageQuerySchema,
  type AiUsage,
  type AiUsageQuery,
  type AiUserUsage,
  type AiUserUsageQuery,
} from '@sanvad/contracts';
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

  @Get('ai-usage/by-user')
  async aiUsageByUser(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(aiUserUsageQuerySchema)) query: AiUserUsageQuery,
  ): Promise<AiUserUsage> {
    await this.audit.record({
      action: 'admin.ai_usage_by_user_viewed',
      actorId: principal.userId,
      ...(query.userId && { subjectId: query.userId }),
      metadata: { period: query.period, periods: query.periods },
    });
    return this.usage.byUser(query);
  }
}
