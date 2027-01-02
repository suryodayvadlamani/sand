import { Inject, Injectable } from '@nestjs/common';
import { schema, type Database } from '@sanvad/db';
import { EVALUATION_COST_CREDITS, MOCK_INTERVIEW_COST_CREDITS } from '@sanvad/domain';
import { CreditsService, DATABASE } from '@sanvad/server';
import { and, eq, lt } from 'drizzle-orm';

const { interviews, practiceAttempts, verifications } = schema;
/** Far longer than any evaluation can run, so live work is never touched. */
const STALE_AFTER_MS = 10 * 60 * 1_000;

@Injectable()
export class Maintenance {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CreditsService) private readonly credits: CreditsService,
  ) {}

  /** Returns the credit for any evaluation a crash left unfinished. */
  async recoverStaleAttempts(now = new Date()): Promise<number> {
    const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
    return this.db.transaction(async (tx) => {
      const stale = await tx
        .update(practiceAttempts)
        .set({ status: 'failed' })
        .where(
          and(eq(practiceAttempts.status, 'pending'), lt(practiceAttempts.startedAt, staleBefore)),
        )
        .returning();
      for (const { userId, orgId, reservationId } of stale) {
        if (!reservationId) continue;
        await this.credits.release(
          { userId, orgId, reservationId, credits: EVALUATION_COST_CREDITS },
          tx,
        );
      }
      return stale.length;
    });
  }

  /** Gives the credits back for any interview whose scoring was lost. The person can try again. */
  async recoverStaleInterviews(now = new Date()): Promise<number> {
    const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
    return this.db.transaction(async (tx) => {
      const stale = await tx
        .update(interviews)
        .set({ status: 'failed' })
        .where(and(eq(interviews.status, 'scoring'), lt(interviews.scoringStartedAt, staleBefore)))
        .returning();
      for (const { userId, orgId, reservationId } of stale) {
        await this.credits.release(
          { userId, orgId, reservationId, credits: MOCK_INTERVIEW_COST_CREDITS },
          tx,
        );
      }
      return stale.length;
    });
  }

  async purgeExpiredVerifications(now = new Date()): Promise<number> {
    const result = await this.db.delete(verifications).where(lt(verifications.expiresAt, now));
    return result.rowCount ?? 0;
  }
}
