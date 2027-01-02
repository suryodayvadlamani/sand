import { Module } from '@nestjs/common';
import { CoachingModule } from '../coaching/coaching.module.js';
import { InterviewModule } from '../interview/interview.module.js';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressRepository } from './progress.repository.js';
import { ProgressService } from './progress.service.js';

@Module({
  imports: [CoachingModule, InterviewModule, PreparationModule],
  controllers: [ProgressController],
  providers: [ProgressRepository, ProgressService],
})
export class ProgressModule {}
