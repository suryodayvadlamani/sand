import { Module } from '@nestjs/common';
import { QueueModule } from '@sanvad/server';
import { PracticeModule } from '../practice/practice.module.js';
import { PreparationModule } from '../preparation/preparation.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { AccountController } from './account.controller.js';
import { PrivacyService } from './privacy.service.js';

@Module({
  imports: [ProfileModule, PracticeModule, PreparationModule, QueueModule],
  controllers: [AccountController],
  providers: [PrivacyService],
})
export class AccountModule {}
