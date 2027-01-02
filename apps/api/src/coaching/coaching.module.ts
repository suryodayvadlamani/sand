import { Module } from '@nestjs/common';
import { AiModule } from '@sanvad/server';
import { InterviewModule } from '../interview/interview.module.js';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { CoachingController } from './coaching.controller.js';
import { CoachingRepository } from './coaching.repository.js';
import { CoachingService } from './coaching.service.js';

@Module({
  imports: [AiModule, InterviewModule, PreparationModule, ProfileModule],
  controllers: [CoachingController],
  providers: [CoachingRepository, CoachingService],
  exports: [CoachingRepository],
})
export class CoachingModule {}
