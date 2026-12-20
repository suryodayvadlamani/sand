import { Body, Controller, Delete, Get, HttpCode, Inject } from '@nestjs/common';
import {
  deleteAccountSchema,
  type Credits,
  type DataExport,
  type DeleteAccount,
} from '@sanvad/contracts';
import { AppError, CreditsService } from '@sanvad/server';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { toLedgerEntry } from './ledger-entry.js';
import { PrivacyService } from './privacy.service.js';

@Controller('v1')
export class AccountController {
  constructor(
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
  ) {}

  @Get('credits')
  async showCredits(@CurrentPrincipal() { userId }: Principal): Promise<Credits> {
    const [balance, entries] = await Promise.all([
      this.credits.balance(userId),
      this.credits.recentEntries(userId),
    ]);
    return { balance, entries: entries.map(toLedgerEntry) };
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
