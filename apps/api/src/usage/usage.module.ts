import { Module } from '@nestjs/common';
import { TokenUsage } from './token-usage.js';
import { UsageController } from './usage.controller.js';

@Module({ controllers: [UsageController], providers: [TokenUsage], exports: [TokenUsage] })
export class UsageModule {}
