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
import type {
  Interview,
  InterviewNarrative,
  InterviewReport,
  InterviewStatus,
  InterviewTurn,
  QuestionEvaluation,
  StudyGap,
} from '@sanvad/contracts';
import { createdAt, owner, primaryId } from './columns.js';
import { targetRoles } from './preparation.js';

export const interviews = pgTable(
  'interviews',
  {
    id: primaryId(),
    ...owner(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => targetRoles.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<Interview['kind']>().notNull(),
    status: text('status').$type<InterviewStatus>().notNull().default('active'),
    /** Position of the question being asked, from 0. */
    questionIndex: integer('question_index').notNull().default(0),
    followUps: integer('follow_ups').notNull().default(0),
    /** Credits held for this interview. Settled when it is scored, fails or is deleted. */
    reservationId: uuid('reservation_id').notNull(),
    simulated: boolean('simulated').notNull(),
    overall: integer('overall'),
    narrative: jsonb('narrative').$type<InterviewNarrative>(),
    createdAt: createdAt(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    /** When the latest scoring began; used to recover work a crash left unfinished. */
    scoringStartedAt: timestamp('scoring_started_at', { withTimezone: true }),
  },
  (t) => [
    index('interviews_user_created_idx').on(t.userId, t.createdAt),
    index('interviews_role_idx').on(t.roleId),
    // One interview at a time, so a double click can't hold credits twice.
    uniqueIndex('interviews_one_active_idx')
      .on(t.userId)
      .where(sql`${t.status} = 'active'`),
    index('interviews_scoring_idx')
      .on(t.scoringStartedAt)
      .where(sql`${t.status} = 'scoring'`),
    check('interviews_done_chk', sql`(${t.status} = 'done') = (${t.narrative} is not null)`),
  ],
);

export const interviewQuestions = pgTable(
  'interview_questions',
  {
    id: primaryId(),
    ...owner(),
    interviewId: uuid('interview_id')
      .notNull()
      .references(() => interviews.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: text('kind').$type<InterviewReport['questions'][number]['kind']>().notNull(),
    topic: text('topic').$type<StudyGap['topic']>().notNull(),
    text: text('text').notNull(),
    lookFor: jsonb('look_for').$type<string[]>().notNull(),
    evaluation: jsonb('evaluation').$type<QuestionEvaluation>(),
  },
  (t) => [
    uniqueIndex('interview_questions_position_idx').on(t.interviewId, t.position),
    index('interview_questions_user_idx').on(t.userId),
  ],
);

export const interviewTurns = pgTable(
  'interview_turns',
  {
    id: primaryId(),
    ...owner(),
    interviewId: uuid('interview_id')
      .notNull()
      .references(() => interviews.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    questionIndex: integer('question_index').notNull(),
    speaker: text('speaker').$type<InterviewTurn['speaker']>().notNull(),
    text: text('text').notNull(),
    skipped: boolean('skipped').notNull().default(false),
    /** Set on the person's turns, so sending an answer again changes nothing. */
    submissionId: uuid('submission_id'),
    createdAt: createdAt(),
  },
  (t) => [
    // Also stops two answers sent at once from both being accepted.
    uniqueIndex('interview_turns_position_idx').on(t.interviewId, t.position),
    uniqueIndex('interview_turns_submission_idx').on(t.interviewId, t.submissionId),
    index('interview_turns_user_idx').on(t.userId),
  ],
);
