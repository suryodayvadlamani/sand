import { Module } from '@nestjs/common';
import { QueueModule } from '@sanvad/server';
import { CoachingModule } from '../coaching/coaching.module.js';
import { InterviewModule } from '../interview/interview.module.js';
import { PracticeModule } from '../practice/practice.module.js';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { AccountController } from './account.controller.js';
import { PrivacyService } from './privacy.service.js';

@Module({
  imports: [
    ProfileModule,
    PracticeModule,
    PreparationModule,
    InterviewModule,
    CoachingModule,
    QueueModule,
  ],
  controllers: [AccountController],
  providers: [PrivacyService],
})
export class AccountModule {}
