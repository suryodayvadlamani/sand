import { Module } from '@nestjs/common';
import { UsageModule } from '../usage/usage.module.js';
import { AdminController } from './admin.controller.js';
import { AiUsageQueryService } from './ai-usage.js';

@Module({
  imports: [UsageModule],
  controllers: [AdminController],
  providers: [AiUsageQueryService],
})
export class AdminModule {}
