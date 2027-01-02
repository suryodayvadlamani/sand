import { Module, type DynamicModule } from '@nestjs/common';
import {
  AiModule,
  AuditLog,
  CreditsService,
  PlatformModule,
  type BaseConfig,
  type Logger,
} from '@sanvad/server';
import { Consumers } from './consumers.js';
import { AccountEraser } from './jobs/account-eraser.js';
import { InterviewScorer } from './jobs/interview-scorer.js';
import { Maintenance } from './jobs/maintenance.js';

@Module({})
export class WorkerModule {
  static forRoot(config: BaseConfig, logger: Logger): DynamicModule {
    return {
      module: WorkerModule,
      imports: [PlatformModule.forRoot(config, logger), AiModule],
      providers: [AuditLog, CreditsService, AccountEraser, InterviewScorer, Maintenance, Consumers],
    };
  }
}
