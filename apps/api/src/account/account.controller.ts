import { Body, Controller, Delete, Get, HttpCode, Inject, Post } from '@nestjs/common';
import {
  deleteAccountSchema,
  testTopUpSchema,
  type Credits,
  type DataExport,
  type DeleteAccount,
  type TestTopUp,
} from '@sanvad/contracts';
import { TEST_TOP_UP_CREDITS } from '@sanvad/domain';
import { AppError, CONFIG, CreditsService } from '@sanvad/server';
import type { ApiConfig } from '../config.js';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { toLedgerEntry } from './ledger-entry.js';
import { PrivacyService } from './privacy.service.js';

@Controller('v1')
export class AccountController {
  private readonly testTopUpAvailable: boolean;

  constructor(
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
    @Inject(CONFIG) config: ApiConfig,
  ) {
    this.testTopUpAvailable = config.environment !== 'production';
  }

  @Get('credits')
  async showCredits(@CurrentPrincipal() { userId }: Principal): Promise<Credits> {
    const [balance, entries] = await Promise.all([
      this.credits.balance(userId),
      this.credits.recentEntries(userId),
    ]);
    return {
      balance,
      entries: entries.map(toLedgerEntry),
      testTopUpAvailable: this.testTopUpAvailable,
    };
  }

  /** Free credits for trying the app out. Production answers as if this did not exist. */
  @Post('credits/test-top-up')
  @HttpCode(200)
  async addTestCredits(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(testTopUpSchema)) { requestId }: TestTopUp,
  ): Promise<Credits> {
    if (!this.testTopUpAvailable) throw new AppError('NOT_FOUND', 'Not found.');
    await this.credits.grant(principal, {
      credits: TEST_TOP_UP_CREDITS,
      reason: 'Test credits',
      idempotencyKey: `test-top-up:${principal.userId}:${requestId}`,
    });
    return this.showCredits(principal);
  }

  @Get('privacy/export')
  exportData(@CurrentPrincipal() principal: Principal): Promise<DataExport> {
    return this.privacy.export(principal);
  }

  @Delete('privacy/account')
  @HttpCode(202)
  async deleteAccount(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(deleteAccountSchema)) { confirmEmail }: DeleteAccount,
  ): Promise<{ status: 'accepted' }> {
    if (confirmEmail.toLowerCase() !== principal.email.toLowerCase()) {
      throw new AppError('VALIDATION_FAILED', 'That email does not match your account.');
    }
    await this.privacy.requestDeletion(principal.userId);
    return { status: 'accepted' };
  }
}
