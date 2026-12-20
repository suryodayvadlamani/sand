import { Module } from '@nestjs/common';
import { AiModule } from '@sanvad/server';
import { ProfileModule } from '../profile/profile.module.js';
import { PracticeController } from './practice.controller.js';
import { PracticeRepository } from './practice.repository.js';
import { SubmitAnswer } from './submit-answer.js';

@Module({
  imports: [AiModule, ProfileModule],
  controllers: [PracticeController],
  providers: [PracticeRepository, SubmitAnswer],
  exports: [PracticeRepository],
})
export class PracticeModule {}
