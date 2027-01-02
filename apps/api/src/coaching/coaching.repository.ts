import { Inject, Injectable } from '@nestjs/common';
import type { CoachingSession, CoachingSummary } from '@sanvad/contracts';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import {
  coachingScores,
  INTERVIEW_LIMITS,
  retestPassed,
  type PassedRetest,
  type QuestionTries,
} from '@sanvad/domain';
import { DATABASE, type Owner } from '@sanvad/server';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

const { coachingAnswers, coachingQuestions, coachingSessions, targetRoles } = schema;

type SessionRow = typeof coachingSessions.$inferSelect;
type QuestionRow = typeof coachingQuestions.$inferSelect;
type AnswerRow = typeof coachingAnswers.$inferSelect;
type RoleRow = typeof targetRoles.$inferSelect;

/** One practice session with everything in it. */
export type CoachingRecord = {
  session: SessionRow;
  role: RoleRow;
  questions: QuestionRow[];
  answers: AnswerRow[];
};
export type NewCoachingQuestion = Pick<QuestionRow, 'kind' | 'topic' | 'text' | 'lookFor' | 'hint'>;

const triesIn = ({ questions, answers }: CoachingRecord): QuestionTries[] =>
  questions.map(({ position }) =>
    answers
      .filter(({ questionIndex }) => questionIndex === position)
      .map(({ evaluation }) => evaluation.overall),
  );

export function toCoachingSummary(record: CoachingRecord): CoachingSummary {
  const { session, role, questions } = record;
  const tries = triesIn(record);
  const { first, latest } = coachingScores(tries);
  return {
    id: session.id,
    role: { id: role.id, title: role.title },
    kind: session.kind,
    topic: session.topic,
    status: session.status,
    questionCount: questions.length,
    questionNumber: session.questionIndex + 1,
    firstScore: first,
    latestScore: latest,
    passed: session.topic && session.status === 'done' ? retestPassed(tries) : null,
    simulated: session.simulated,
    startedAt: session.createdAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
  };
}

export const toCoachingSession = (record: CoachingRecord): CoachingSession => ({
  ...toCoachingSummary(record),
  questions: record.questions
    .filter(({ position }) => position <= record.session.questionIndex)
    .map(({ position, kind, text, hint, hintShown }) => ({
      number: position + 1,
      kind,
      text,
      hint: hintShown ? hint : null,
      answers: record.answers
        .filter(({ questionIndex }) => questionIndex === position)
        .map(({ id, text: answer, evaluation }) => ({ id, text: answer, evaluation })),
    })),
});

/** Retests someone passed for one role, which clear a topic from their weak spots. */
export const passedRetests = (records: readonly CoachingRecord[], roleId: string): PassedRetest[] =>
  records.flatMap((record) => {
    const { topic, endedAt } = record.session;
    if (record.role.id !== roleId || !topic || !endedAt) return [];
    return retestPassed(triesIn(record)) ? { topic, at: endedAt } : [];
  });

/** Coached practice. Every query filters by the person's user id. */
@Injectable()
export class CoachingRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  transaction<T>(work: (tx: DatabaseExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  /** Newest first. */
  all(userId: string): Promise<CoachingRecord[]> {
    return this.records(userId);
  }

  async find(userId: string, id: string): Promise<CoachingRecord | undefined> {
    return (await this.records(userId, id))[0];
  }

  async hasActive(userId: string): Promise<boolean> {
    const active = and(eq(coachingSessions.userId, userId), eq(coachingSessions.status, 'active'));
    return (await this.db.$count(coachingSessions, active)) > 0;
  }

  /** The latest questions practised for a role, so new ones can avoid them. */
  async recentQuestions(userId: string, roleId: string): Promise<string[]> {
    const rows = await this.db
      .select({ text: coachingQuestions.text })
      .from(coachingQuestions)
      .innerJoin(coachingSessions, eq(coachingSessions.id, coachingQuestions.sessionId))
      .where(and(eq(coachingSessions.userId, userId), eq(coachingSessions.roleId, roleId)))
      .orderBy(desc(coachingSessions.createdAt), asc(coachingQuestions.position))
      .limit(INTERVIEW_LIMITS.questionsToAvoid);
    return rows.map(({ text }) => text);
  }

  /** Returns undefined when the person already has a session in progress. */
  async create(
    { userId, orgId }: Owner,
    input: Pick<SessionRow, 'roleId' | 'kind' | 'topic' | 'simulated'> & {
      questions: NewCoachingQuestion[];
    },
  ): Promise<string | undefined> {
    const { questions, ...session } = input;
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(coachingSessions)
        .values({ userId, orgId, ...session })
        .onConflictDoNothing()
        .returning({ id: coachingSessions.id });
      if (!row) return undefined;
      await tx.insert(coachingQuestions).values(
        questions.map(({ kind, topic, text, lookFor, hint }, position) => ({
          userId,
          orgId,
          sessionId: row.id,
          position,
          kind,
          topic,
          text,
          lookFor,
          hint,
        })),
      );
      return row.id;
    });
  }

  /** Holds the session until the transaction ends, so its question can't change meanwhile. */
  async lock(tx: DatabaseExecutor, id: string): Promise<SessionRow | undefined> {
    const [row] = await tx
      .select()
      .from(coachingSessions)
      .where(eq(coachingSessions.id, id))
      .for('update');
    return row;
  }

  /** Returns false when this submission was stored before. */
  async addAnswer(
    tx: DatabaseExecutor,
    { userId, orgId, id: sessionId, questionIndex }: SessionRow,
    answer: Pick<AnswerRow, 'text' | 'evaluation' | 'submissionId'>,
  ): Promise<boolean> {
    const rows = await tx
      .insert(coachingAnswers)
      .values({ userId, orgId, sessionId, questionIndex, ...answer })
      .onConflictDoNothing()
      .returning({ id: coachingAnswers.id });
    return rows.length > 0;
  }

  async showHint(sessionId: string, position: number): Promise<void> {
    await this.db
      .update(coachingQuestions)
      .set({ hintShown: true })
      .where(
        and(eq(coachingQuestions.sessionId, sessionId), eq(coachingQuestions.position, position)),
      );
  }

  /** Does nothing when the session has already left the question at `from`. */
  async moveOn(id: string, { from, last }: { from: number; last: boolean }): Promise<void> {
    await this.db
      .update(coachingSessions)
      .set(last ? { status: 'done', endedAt: sql`now()` } : { questionIndex: from + 1 })
      .where(
        and(
          eq(coachingSessions.id, id),
          eq(coachingSessions.status, 'active'),
          eq(coachingSessions.questionIndex, from),
        ),
      );
  }

  async finish(id: string): Promise<void> {
    await this.db
      .update(coachingSessions)
      .set({ status: 'done', endedAt: sql`now()` })
      .where(and(eq(coachingSessions.id, id), eq(coachingSessions.status, 'active')));
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(coachingSessions)
      .where(and(eq(coachingSessions.userId, userId), eq(coachingSessions.id, id)))
      .returning({ id: coachingSessions.id });
    return rows.length > 0;
  }

  private async records(userId: string, id?: string): Promise<CoachingRecord[]> {
    const [rows, questions, answers] = await Promise.all([
      this.db
        .select({ session: coachingSessions, role: targetRoles })
        .from(coachingSessions)
        .innerJoin(targetRoles, eq(targetRoles.id, coachingSessions.roleId))
        .where(
          and(eq(coachingSessions.userId, userId), id ? eq(coachingSessions.id, id) : undefined),
        )
        .orderBy(desc(coachingSessions.createdAt)),
      this.db
        .select()
        .from(coachingQuestions)
        .where(
          and(
            eq(coachingQuestions.userId, userId),
            id ? eq(coachingQuestions.sessionId, id) : undefined,
          ),
        )
        .orderBy(asc(coachingQuestions.position)),
      this.db
        .select()
        .from(coachingAnswers)
        .where(
          and(
            eq(coachingAnswers.userId, userId),
            id ? eq(coachingAnswers.sessionId, id) : undefined,
          ),
        )
        .orderBy(asc(coachingAnswers.createdAt)),
    ]);
    return rows.map(({ session, role }) => ({
      session,
      role,
      questions: questions.filter(({ sessionId }) => sessionId === session.id),
      answers: answers.filter(({ sessionId }) => sessionId === session.id),
    }));
  }
}
