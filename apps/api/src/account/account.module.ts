import { Module } from '@nestjs/common';
import { QueueModule } from '@sanvad/server';
import { PracticeModule } from '../practice/practice.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { AccountController } from './account.controller.js';
import { PrivacyService } from './privacy.service.js';

@Module({
  imports: [ProfileModule, PracticeModule, QueueModule],
  controllers: [AccountController],
  providers: [PrivacyService],
})
export class AccountModule {}
