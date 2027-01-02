import { Module } from '@nestjs/common';
import { AiModule, QueueModule } from '@sanvad/server';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { InterviewController } from './interview.controller.js';
import { InterviewRepository } from './interview.repository.js';
import { InterviewService } from './interview.service.js';

@Module({
  imports: [AiModule, PreparationModule, ProfileModule, QueueModule],
  controllers: [InterviewController],
  providers: [InterviewRepository, InterviewService],
  exports: [InterviewRepository],
})
export class InterviewModule {}
