import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuditLog, CreditsService, PlatformModule, RateLimiter, type Logger } from '@sanvad/server';
import { AccountModule } from './account/account.module.js';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CoachingModule } from './coaching/coaching.module.js';
import type { ApiConfig } from './config.js';
import { HealthController } from './health/health.controller.js';
import { ErrorFilter } from './http/error.filter.js';
import { InterviewModule } from './interview/interview.module.js';
import { PracticeModule } from './practice/practice.module.js';
import { PreparationModule } from './preparation/preparation.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { UsageModule } from './usage/usage.module.js';

@Global()
@Module({
  providers: [AuditLog, CreditsService, RateLimiter],
  exports: [AuditLog, CreditsService, RateLimiter],
})
class SharedServicesModule {}

@Module({})
export class AppModule {
  static forRoot(config: ApiConfig, logger: Logger): DynamicModule {
    return {
      module: AppModule,
      imports: [
        PlatformModule.forRoot(config, logger),
        SharedServicesModule,
        AuthModule,
        ProfileModule,
        PracticeModule,
        PreparationModule,
        InterviewModule,
        CoachingModule,
        ProgressModule,
        AccountModule,
        AdminModule,
        UsageModule,
      ],
      controllers: [HealthController],
      providers: [{ provide: APP_FILTER, useClass: ErrorFilter }],
    };
  }
}
