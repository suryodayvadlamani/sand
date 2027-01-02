import { Module } from '@nestjs/common';
import { InterviewModule } from '../interview/interview.module.js';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressRepository } from './progress.repository.js';
import { ProgressService } from './progress.service.js';

@Module({
  imports: [InterviewModule, PreparationModule],
  controllers: [ProgressController],
  providers: [ProgressRepository, ProgressService],
})
export class ProgressModule {}
