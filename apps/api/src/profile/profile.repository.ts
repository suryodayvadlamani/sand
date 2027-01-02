import { Inject, Injectable } from '@nestjs/common';
import {
  CONSENT_VERSION,
  type Consent,
  type ConsentPurpose,
  type Profile,
  type RecordConsent,
  type UpdateProfile,
} from '@sanvad/contracts';
import { schema, type Database } from '@sanvad/db';
import { DATABASE, type Owner } from '@sanvad/server';
import { and, desc, eq } from 'drizzle-orm';

const { consents, profiles } = schema;

const toProfile = (row: typeof profiles.$inferSelect): Profile => ({
  targetRole: row.targetRole,
  experienceLevel: row.experienceLevel,
  yearsOfExperience: row.yearsOfExperience,
  skills: row.skills,
  experienceSummary: row.experienceSummary,
  currentRole: row.currentRole,
  projects: row.projects,
  education: row.education,
  updatedAt: row.updatedAt.toISOString(),
});

const toConsent = (row: typeof consents.$inferSelect): Consent => ({
  purpose: row.purpose,
  granted: row.granted,
  version: row.version,
  recordedAt: row.createdAt.toISOString(),
});

@Injectable()
export class ProfileRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async find(userId: string): Promise<Profile | null> {
    const [row] = await this.db.select().from(profiles).where(eq(profiles.userId, userId));
    return row ? toProfile(row) : null;
  }

  async save(owner: Owner, input: UpdateProfile): Promise<Profile> {
    const values = { ...input, updatedAt: new Date() };
    const [row] = await this.db
      .insert(profiles)
      .values({ userId: owner.userId, orgId: owner.orgId, ...values })
      .onConflictDoUpdate({ target: profiles.userId, set: values })
      .returning();
    if (!row) throw new Error('Profile upsert returned no row');
    return toProfile(row);
  }

  /** Current decision for each purpose the person has been asked about. */
  async currentConsents(userId: string): Promise<Consent[]> {
    const rows = await this.db
      .selectDistinctOn([consents.purpose])
      .from(consents)
      .where(eq(consents.userId, userId))
      .orderBy(consents.purpose, desc(consents.createdAt));
    return rows.map(toConsent);
  }

  async consentHistory(userId: string): Promise<Consent[]> {
    const rows = await this.db
      .select()
      .from(consents)
      .where(eq(consents.userId, userId))
      .orderBy(desc(consents.createdAt));
    return rows.map(toConsent);
  }

  async recordConsent(owner: Owner, input: RecordConsent): Promise<Consent> {
    const [row] = await this.db
      .insert(consents)
      .values({ userId: owner.userId, orgId: owner.orgId, ...input })
      .returning();
    if (!row) throw new Error('Consent insert returned no row');
    return toConsent(row);
  }

  /** True only for a current "yes" to the current version of the notice. */
  async hasConsent(userId: string, purpose: ConsentPurpose): Promise<boolean> {
    const [row] = await this.db
      .select()
      .from(consents)
      .where(and(eq(consents.userId, userId), eq(consents.purpose, purpose)))
      .orderBy(desc(consents.createdAt))
      .limit(1);
    return row?.granted === true && row.version === CONSENT_VERSION;
  }
}
