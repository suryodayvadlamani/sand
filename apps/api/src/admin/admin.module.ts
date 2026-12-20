import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AiUsageQueryService } from './ai-usage.js';

@Module({ controllers: [AdminController], providers: [AiUsageQueryService] })
export class AdminModule {}
