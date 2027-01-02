import type { CoachingSummary, QuestionEvaluation } from '@sanvad/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, owner, primaryId } from './columns.js';
import type { interviewQuestions } from './interview.js';
import { targetRoles } from './preparation.js';

type Question = typeof interviewQuestions.$inferSelect;

/** Practice for one role with feedback after every answer. A topic makes it a retest. */
export const coachingSessions = pgTable(
  'coaching_sessions',
  {
    id: primaryId(),
    ...owner(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => targetRoles.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<CoachingSummary['kind']>().notNull(),
    topic: text('topic').$type<NonNullable<CoachingSummary['topic']>>(),
    status: text('status').$type<CoachingSummary['status']>().notNull().default('active'),
    /** Position of the question being asked, from 0. */
    questionIndex: integer('question_index').notNull().default(0),
    simulated: boolean('simulated').notNull(),
    createdAt: createdAt(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => [
    index('coaching_sessions_user_created_idx').on(t.userId, t.createdAt),
    index('coaching_sessions_role_idx').on(t.roleId),
    // One at a time, so a double click can't start two.
    uniqueIndex('coaching_sessions_one_active_idx')
      .on(t.userId)
      .where(sql`${t.status} = 'active'`),
    check('coaching_sessions_done_chk', sql`(${t.status} = 'done') = (${t.endedAt} is not null)`),
  ],
);

export const coachingQuestions = pgTable(
  'coaching_questions',
  {
    id: primaryId(),
    ...owner(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => coachingSessions.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: text('kind').$type<Question['kind']>().notNull(),
    topic: text('topic').$type<Question['topic']>().notNull(),
    text: text('text').notNull(),
    lookFor: jsonb('look_for').$type<string[]>().notNull(),
    hint: text('hint').notNull(),
    hintShown: boolean('hint_shown').notNull().default(false),
  },
  (t) => [
    uniqueIndex('coaching_questions_position_idx').on(t.sessionId, t.position),
    index('coaching_questions_user_idx').on(t.userId),
  ],
);

/** Only scored answers are stored, together with the credit they used. */
export const coachingAnswers = pgTable(
  'coaching_answers',
  {
    id: primaryId(),
    ...owner(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => coachingSessions.id, { onDelete: 'cascade' }),
    questionIndex: integer('question_index').notNull(),
    text: text('text').notNull(),
    evaluation: jsonb('evaluation').$type<QuestionEvaluation>().notNull(),
    submissionId: uuid('submission_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('coaching_answers_submission_idx').on(t.sessionId, t.submissionId),
    index('coaching_answers_user_idx').on(t.userId),
  ],
);
