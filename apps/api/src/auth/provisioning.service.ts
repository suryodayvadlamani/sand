import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database } from '@sanvad/db';
import { SIGNUP_GRANT_CREDITS } from '@sanvad/domain';
import { CreditsService, DATABASE } from '@sanvad/server';

/**
 * Gives each account its personal organization and free credits. Every step is
 * idempotent and it runs at each sign-in, so a half-finished sign-up repairs itself.
 */
@Injectable()
export class ProvisioningService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CreditsService) private readonly credits: CreditsService,
  ) {}

  async ensure(userId: string): Promise<{ orgId: string }> {
    const orgId = `personal-${userId}`;
    await this.db.transaction(async (tx) => {
      await tx
        .insert(schema.organizations)
        .values({ id: orgId, name: 'Personal', slug: orgId })
        .onConflictDoNothing();
      await tx
        .insert(schema.memberships)
        .values({ id: `${orgId}-owner`, organizationId: orgId, userId, role: 'owner' })
        .onConflictDoNothing();
      await this.credits.grant(
        { userId, orgId },
        {
          credits: SIGNUP_GRANT_CREDITS,
          reason: 'Welcome credits',
          idempotencyKey: `signup:${userId}`,
        },
        tx,
      );
    });
    return { orgId };
  }
}
