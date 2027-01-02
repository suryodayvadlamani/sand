import { boolean, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { ConsentPurpose, ExperienceLevel } from '@sanvad/contracts';
import { createdAt, owner, primaryId } from './columns.js';

export const profiles = pgTable('profiles', {
  ...owner(),
  userId: owner().userId.primaryKey(),
  targetRole: text('target_role').notNull(),
  experienceLevel: text('experience_level').$type<ExperienceLevel>().notNull(),
  yearsOfExperience: integer('years_of_experience').notNull(),
  skills: jsonb('skills').$type<string[]>().notNull(),
  experienceSummary: text('experience_summary').notNull(),
  currentRole: text('current_role').notNull().default(''),
  projects: text('projects').notNull().default(''),
  education: text('education').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Append-only consent history. The newest row per purpose is the current decision. */
export const consents = pgTable(
  'consents',
  {
    id: primaryId(),
    ...owner(),
    purpose: text('purpose').$type<ConsentPurpose>().notNull(),
    granted: boolean('granted').notNull(),
    version: text('version').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('consents_user_purpose_idx').on(t.userId, t.purpose, t.createdAt)],
);
