import { Module } from '@nestjs/common';
import { AiModule } from '@sanvad/server';
import { ProfileModule } from '../profile/profile.module.js';
import { PreparationController } from './preparation.controller.js';
import { PreparationRepository } from './preparation.repository.js';
import { PreparationService } from './preparation.service.js';

@Module({
  imports: [AiModule, ProfileModule],
  controllers: [PreparationController],
  providers: [PreparationRepository, PreparationService],
  exports: [PreparationRepository],
})
export class PreparationModule {}
