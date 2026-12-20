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
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { Competency, Evaluation, Question } from '@sanvad/contracts';
import { createdAt, owner, primaryId } from './columns.js';

export const questions = pgTable(
  'questions',
  {
    id: primaryId(),
    /** Stable key so reseeding updates a question instead of duplicating it. */
    slug: text('slug').notNull().unique(),
    prompt: text('prompt').notNull(),
    competency: text('competency').$type<Competency>().notNull(),
    difficulty: text('difficulty').$type<Question['difficulty']>().notNull(),
    hint: text('hint').notNull(),
    /** What a strong answer covers. Given to the evaluator, never to the client. */
    lookFor: jsonb('look_for').$type<string[]>().notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('questions_competency_idx').on(t.competency)],
);

export const practiceAttempts = pgTable(
  'practice_attempts',
  {
    id: primaryId(),
    ...owner(),
    submissionId: uuid('submission_id').notNull(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id),
    retryOfAttemptId: uuid('retry_of_attempt_id').references(
      (): AnyPgColumn => practiceAttempts.id,
      { onDelete: 'set null' },
    ),
    answer: text('answer').notNull(),
    hintUsed: boolean('hint_used').notNull(),
    status: text('status', { enum: ['pending', 'evaluated', 'failed'] })
      .notNull()
      .default('pending'),
    /** Credit reservation that pays for the evaluation in progress or finished. */
    reservationId: uuid('reservation_id'),
    evaluation: jsonb('evaluation').$type<Evaluation>(),
    overall: integer('overall'),
    createdAt: createdAt(),
    /** When the latest evaluation started; used to recover work a crash left pending. */
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('practice_attempts_submission_idx').on(t.userId, t.submissionId),
    index('practice_attempts_user_created_idx').on(t.userId, t.createdAt, t.id),
    index('practice_attempts_pending_idx')
      .on(t.startedAt)
      .where(sql`${t.status} = 'pending'`),
    check(
      'practice_attempts_evaluated_chk',
      sql`(${t.status} = 'evaluated') = (${t.evaluation} is not null)`,
    ),
  ],
);

export const questionSkips = pgTable(
  'question_skips',
  {
    id: primaryId(),
    ...owner(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [index('question_skips_user_idx').on(t.userId, t.createdAt)],
);
