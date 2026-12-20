import { Inject, Injectable } from '@nestjs/common';
import type {
  Attempt,
  AttemptPage,
  Competency,
  Evaluation,
  ListAttemptsQuery,
  Question,
  SubmitAnswer,
} from '@sanvad/contracts';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import type { SelectionHistory } from '@sanvad/domain';
import { DATABASE, type Owner } from '@sanvad/server';
import { and, avg, desc, eq, sql, type SQL } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';

const { practiceAttempts, questions, questionSkips } = schema;

export type QuestionRecord = typeof questions.$inferSelect;
export type AttemptRecord = typeof practiceAttempts.$inferSelect;

const HISTORY_LIMIT = 200;

export const toQuestion = ({ id, prompt, competency, difficulty }: QuestionRecord): Question => ({
  id,
  prompt,
  competency,
  difficulty,
});

export const toAttempt = (attempt: AttemptRecord, question: QuestionRecord): Attempt => ({
  id: attempt.id,
  question: toQuestion(question),
  answer: attempt.answer,
  status: attempt.status,
  evaluation: attempt.evaluation,
  hintUsed: attempt.hintUsed,
  retryOfAttemptId: attempt.retryOfAttemptId,
  createdAt: attempt.createdAt.toISOString(),
});

/** Practice data. Every query on a person's rows filters by their user id. */
@Injectable()
export class PracticeRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  transaction<T>(work: (tx: DatabaseExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  activeQuestions(competency?: Competency): Promise<QuestionRecord[]> {
    const active = eq(questions.active, true);
    return this.db
      .select()
      .from(questions)
      .where(competency ? and(active, eq(questions.competency, competency)) : active);
  }

  async findQuestion(id: string): Promise<QuestionRecord | undefined> {
    const [row] = await this.db
      .select()
      .from(questions)
      .where(and(eq(questions.id, id), eq(questions.active, true)));
    return row;
  }

  async selectionHistory(userId: string): Promise<SelectionHistory> {
    const evaluated = and(
      eq(practiceAttempts.userId, userId),
      eq(practiceAttempts.status, 'evaluated'),
    );
    const seen = unionAll(
      this.db
        .select({ questionId: practiceAttempts.questionId, at: practiceAttempts.createdAt })
        .from(practiceAttempts)
        .where(evaluated),
      this.db
        .select({ questionId: questionSkips.questionId, at: questionSkips.createdAt })
        .from(questionSkips)
        .where(eq(questionSkips.userId, userId)),
    )
      .orderBy(sql`2 desc`)
      .limit(HISTORY_LIMIT);
    const averages = this.db
      .select({
        competency: questions.competency,
        average: avg(practiceAttempts.overall).mapWith(Number),
      })
      .from(practiceAttempts)
      .innerJoin(questions, eq(questions.id, practiceAttempts.questionId))
      .where(evaluated)
      .groupBy(questions.competency);
    const [seenRows, averageRows] = await Promise.all([seen, averages]);
    return {
      seenQuestionIds: seenRows.map((row) => row.questionId),
      averageByCompetency: Object.fromEntries(
        averageRows.map((row) => [row.competency, row.average]),
      ),
    };
  }

  async recordSkip(owner: Owner, questionId: string): Promise<void> {
    await this.db
      .insert(questionSkips)
      .values({ userId: owner.userId, orgId: owner.orgId, questionId });
  }

  async findAttempt(userId: string, attemptId: string): Promise<Attempt | undefined> {
    const [row] = await this.joined(
      and(eq(practiceAttempts.userId, userId), eq(practiceAttempts.id, attemptId)),
    );
    return row && toAttempt(row.attempt, row.question);
  }

  async listEvaluated(userId: string, { limit, cursor }: ListAttemptsQuery): Promise<AttemptPage> {
    // Comparing in SQL keeps full timestamp precision, which a JavaScript Date would round.
    const before = cursor
      ? sql`(${practiceAttempts.createdAt}, ${practiceAttempts.id}) < (
          select created_at, id from practice_attempts where id::text = ${cursor} and user_id = ${userId})`
      : undefined;
    const rows = await this.joined(
      and(eq(practiceAttempts.userId, userId), eq(practiceAttempts.status, 'evaluated'), before),
      limit + 1,
    );
    const items = rows.slice(0, limit).map((row) => toAttempt(row.attempt, row.question));
    return { items, nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null };
  }

  async allAttempts(userId: string): Promise<Attempt[]> {
    const rows = await this.joined(eq(practiceAttempts.userId, userId));
    return rows.map((row) => toAttempt(row.attempt, row.question));
  }

  /**
   * Creates the attempt for a submission, or returns the one already there,
   * locked so that two copies of one request are handled in turn.
   */
  async openAttempt(
    tx: DatabaseExecutor,
    owner: Owner,
    input: SubmitAnswer,
  ): Promise<{ attempt: AttemptRecord; created: boolean }> {
    const [inserted] = await tx
      .insert(practiceAttempts)
      .values({
        userId: owner.userId,
        orgId: owner.orgId,
        submissionId: input.submissionId,
        questionId: input.questionId,
        answer: input.answer,
        hintUsed: input.hintUsed,
        retryOfAttemptId: input.retryOfAttemptId ?? null,
      })
      .onConflictDoNothing({ target: [practiceAttempts.userId, practiceAttempts.submissionId] })
      .returning();
    if (inserted) return { attempt: inserted, created: true };
    const [existing] = await tx
      .select()
      .from(practiceAttempts)
      .where(
        and(
          eq(practiceAttempts.userId, owner.userId),
          eq(practiceAttempts.submissionId, input.submissionId),
        ),
      )
      .for('update');
    if (!existing) throw new Error('Attempt vanished while it was being opened');
    return { attempt: existing, created: false };
  }

  async markPending(tx: DatabaseExecutor, attemptId: string, reservationId: string): Promise<void> {
    await tx
      .update(practiceAttempts)
      .set({ status: 'pending', reservationId, startedAt: new Date() })
      .where(eq(practiceAttempts.id, attemptId));
  }

  /** Stores a result only while the attempt still waits on this reservation. */
  async complete(
    tx: DatabaseExecutor,
    waiting: { attemptId: string; reservationId: string },
    evaluation: Evaluation,
  ): Promise<AttemptRecord> {
    const [row] = await tx
      .update(practiceAttempts)
      .set({ status: 'evaluated', evaluation, overall: evaluation.overall })
      .where(waitingOn(waiting))
      .returning();
    if (!row) throw new Error('Attempt was no longer waiting for this evaluation');
    return row;
  }

  /** Returns false when something else already settled the attempt. */
  async fail(
    tx: DatabaseExecutor,
    waiting: { attemptId: string; reservationId: string },
  ): Promise<boolean> {
    const rows = await tx
      .update(practiceAttempts)
      .set({ status: 'failed' })
      .where(waitingOn(waiting))
      .returning({ id: practiceAttempts.id });
    return rows.length > 0;
  }

  private joined(where: SQL | undefined, limit?: number) {
    const query = this.db
      .select({ attempt: practiceAttempts, question: questions })
      .from(practiceAttempts)
      .innerJoin(questions, eq(questions.id, practiceAttempts.questionId))
      .where(where)
      .orderBy(desc(practiceAttempts.createdAt), desc(practiceAttempts.id))
      .$dynamic();
    return limit === undefined ? query : query.limit(limit);
  }
}

const waitingOn = ({ attemptId, reservationId }: { attemptId: string; reservationId: string }) =>
  and(
    eq(practiceAttempts.id, attemptId),
    eq(practiceAttempts.reservationId, reservationId),
    eq(practiceAttempts.status, 'pending'),
  );
