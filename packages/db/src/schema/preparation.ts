import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { InterviewRound, PlanTask, RequiredSkill } from '@sanvad/contracts';
import { createdAt, owner, primaryId } from './columns.js';

/** Resume text only. Files are read on the person's device and never uploaded. */
export const resumes = pgTable(
  'resumes',
  {
    id: primaryId(),
    ...owner(),
    title: text('title').notNull(),
    text: text('text').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('resumes_user_created_idx').on(t.userId, t.createdAt)],
);

/** A job someone is preparing for, as analysed from its description. */
export const targetRoles = pgTable(
  'target_roles',
  {
    id: primaryId(),
    ...owner(),
    title: text('title').notNull(),
    company: text('company').notNull(),
    summary: text('summary').notNull(),
    jobDescription: text('job_description').notNull(),
    interviewDate: date('interview_date', { mode: 'string' }),
    requiredSkills: jsonb('required_skills').$type<RequiredSkill[]>().notNull(),
    niceToHave: jsonb('nice_to_have').$type<string[]>().notNull(),
    rounds: jsonb('rounds').$type<InterviewRound[]>().notNull(),
    /** Theme of each plan week, in order. Tasks live in plan_tasks. */
    weekThemes: jsonb('week_themes').$type<string[]>().notNull(),
    simulated: boolean('simulated').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('target_roles_user_created_idx').on(t.userId, t.createdAt)],
);

export const planTasks = pgTable(
  'plan_tasks',
  {
    id: primaryId(),
    ...owner(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => targetRoles.id, { onDelete: 'cascade' }),
    /** Starts at 1. */
    week: integer('week').notNull(),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    topic: text('topic').$type<PlanTask['topic']>().notNull(),
    doneAt: timestamp('done_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('plan_tasks_role_position_idx').on(t.roleId, t.week, t.position),
    index('plan_tasks_user_idx').on(t.userId),
  ],
);
