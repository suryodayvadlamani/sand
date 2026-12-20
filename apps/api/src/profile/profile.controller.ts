import { Body, Controller, Get, HttpCode, Inject, Post, Put } from '@nestjs/common';
import {
  recordConsentSchema,
  updateProfileSchema,
  type Consent,
  type Me,
  type Profile,
  type RecordConsent,
  type UpdateProfile,
} from '@sanvad/contracts';
import { AuditLog, CreditsService } from '@sanvad/server';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { ProfileRepository } from './profile.repository.js';

@Controller('v1')
export class ProfileController {
  constructor(
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(AuditLog) private readonly audit: AuditLog,
  ) {}

  @Get('me')
  async me(@CurrentPrincipal() principal: Principal): Promise<Me> {
    const { userId, name, email, role } = principal;
    const [profile, consents, creditBalance] = await Promise.all([
      this.profiles.find(userId),
      this.profiles.currentConsents(userId),
      this.credits.balance(userId),
    ]);
    return { id: userId, name, email, role, profile, consents, creditBalance };
  }

  @Put('profile')
  update(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(updateProfileSchema)) input: UpdateProfile,
  ): Promise<Profile> {
    return this.profiles.save(principal, input);
  }

  @Post('consents')
  @HttpCode(200)
  async recordConsent(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(recordConsentSchema)) input: RecordConsent,
  ): Promise<Consent> {
    const consent = await this.profiles.recordConsent(principal, input);
    await this.audit.record({
      action: 'consent.recorded',
      actorId: principal.userId,
      metadata: { ...input },
    });
    return consent;
  }
}
