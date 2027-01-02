import { Inject, Injectable } from '@nestjs/common';
import type { DataExport } from '@sanvad/contracts';
import { schema, type Database } from '@sanvad/db';
import { AuditLog, CreditsService, DATABASE, JobQueue } from '@sanvad/server';
import { eq } from 'drizzle-orm';
import { CoachingRepository, toCoachingSession } from '../coaching/coaching.repository.js';
import type { Principal } from '../http/principal.js';
import { InterviewRepository } from '../interview/interview.repository.js';
import { PracticeRepository } from '../practice/practice.repository.js';
import { PreparationRepository } from '../preparation/preparation.repository.js';
import { ProfileRepository } from '../profile/profile.repository.js';
import { toLedgerEntry } from './ledger-entry.js';

const ALL_ENTRIES = 100_000;

/** Data access and erasure rights under the DPDP Act. */
@Injectable()
export class PrivacyService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(PracticeRepository) private readonly practice: PracticeRepository,
    @Inject(PreparationRepository) private readonly preparation: PreparationRepository,
    @Inject(InterviewRepository) private readonly interviews: InterviewRepository,
    @Inject(CoachingRepository) private readonly coaching: CoachingRepository,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(AuditLog) private readonly audit: AuditLog,
    @Inject(JobQueue) private readonly jobs: JobQueue,
  ) {}

  async export({ userId, name, email, createdAt }: Principal): Promise<DataExport> {
    const [
      profile,
      consents,
      attempts,
      resumes,
      targetRoles,
      tailoredResumes,
      interviews,
      coaching,
      ledger,
    ] = await Promise.all([
      this.profiles.find(userId),
      this.profiles.consentHistory(userId),
      this.practice.allAttempts(userId),
      this.preparation.resumes(userId),
      this.preparation.roles(userId),
      this.preparation.tailoredResumes(userId),
      this.interviews.all(userId),
      this.coaching.all(userId),
      this.credits.recentEntries(userId, ALL_ENTRIES),
    ]);
    await this.audit.record({ action: 'privacy.exported', actorId: userId });
    return {
      exportedAt: new Date().toISOString(),
      account: { id: userId, name, email, createdAt: createdAt.toISOString() },
      profile,
      consents,
      attempts,
      resumes,
      targetRoles,
      tailoredResumes,
      interviews,
      coachingSessions: coaching.map(toCoachingSession),
      creditLedger: ledger.map(toLedgerEntry),
    };
  }

  /** Signs the person out everywhere now; the worker erases the data. */
  async requestDeletion(userId: string): Promise<void> {
    await this.jobs.deleteAccount(userId);
    await this.audit.record({ action: 'privacy.deletion_requested', actorId: userId });
    await this.db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  }
}
