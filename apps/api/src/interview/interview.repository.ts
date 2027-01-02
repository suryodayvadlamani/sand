import { Inject, Injectable } from '@nestjs/common';
import type { Interview, InterviewSummary } from '@sanvad/contracts';
import { schema, type Database, type DatabaseExecutor } from '@sanvad/db';
import { INTERVIEW_LIMITS } from '@sanvad/domain';
import { DATABASE, type Owner, type Reservation } from '@sanvad/server';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { toReport } from './interview-report.js';

const { interviewQuestions, interviews, interviewTurns, targetRoles } = schema;

type InterviewRow = typeof interviews.$inferSelect;
export type QuestionRow = typeof interviewQuestions.$inferSelect;
export type TurnRow = typeof interviewTurns.$inferSelect;
type RoleRow = typeof targetRoles.$inferSelect;

/** One interview with everything needed to continue it or report on it. */
export type InterviewRecord = {
  interview: InterviewRow;
  role: RoleRow;
  questions: QuestionRow[];
  turns: TurnRow[];
};
export type NewQuestion = Pick<QuestionRow, 'kind' | 'topic' | 'text' | 'lookFor'>;
export type NextTurn = {
  submissionId: string;
  answer: { text: string; skipped: boolean };
  reply: { text: string; questionIndex: number; followUps: number };
  finished: boolean;
};

const toSummary = (
  interview: InterviewRow,
  role: Pick<RoleRow, 'id' | 'title' | 'company'>,
  questionCount: number,
): InterviewSummary => ({
  id: interview.id,
  role: { id: role.id, title: role.title, company: role.company },
  kind: interview.kind,
  status: interview.status,
  questionCount,
  questionNumber: interview.questionIndex + 1,
  overall: interview.overall,
  simulated: interview.simulated,
  startedAt: interview.createdAt.toISOString(),
  endedAt: interview.endedAt?.toISOString() ?? null,
});

/** Mock interviews. Every query filters by the person's user id. */
@Injectable()
export class InterviewRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  transaction<T>(work: (tx: DatabaseExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  async list(userId: string): Promise<InterviewSummary[]> {
    const rows = await this.db
      .select({ interview: interviews, role: targetRoles, questions: count(interviewQuestions.id) })
      .from(interviews)
      .innerJoin(targetRoles, eq(targetRoles.id, interviews.roleId))
      .leftJoin(interviewQuestions, eq(interviewQuestions.interviewId, interviews.id))
      .where(eq(interviews.userId, userId))
      .groupBy(interviews.id, targetRoles.id)
      .orderBy(desc(interviews.createdAt));
    return rows.map(({ interview, role, questions }) => toSummary(interview, role, questions));
  }

  async find(userId: string, id: string): Promise<InterviewRecord | undefined> {
    return (await this.records(userId, [id]))[0];
  }

  /** Everything held about a person's interviews, for a data export. */
  async all(userId: string): Promise<Interview[]> {
    const ids = (await this.list(userId)).map(({ id }) => id);
    return Promise.all((await this.records(userId, ids)).map((record) => this.view(record)));
  }

  /** Every finished interview, oldest first. */
  async finished(userId: string): Promise<InterviewRecord[]> {
    const rows = await this.db
      .select({ id: interviews.id })
      .from(interviews)
      .where(and(eq(interviews.userId, userId), eq(interviews.status, 'done')));
    return (
      await this.records(
        userId,
        rows.map(({ id }) => id),
      )
    ).reverse();
  }

  async view(record: InterviewRecord): Promise<Interview> {
    const { interview, role, questions, turns } = record;
    return {
      ...toSummary(interview, role, questions.length),
      turns: turns.map(({ id, speaker, text, questionIndex, skipped }) => ({
        id,
        speaker,
        text,
        questionNumber: questionIndex + 1,
        skipped,
      })),
      report: interview.status === 'done' ? toReport(record, await this.baseline(interview)) : null,
    };
  }

  async hasActive(userId: string): Promise<boolean> {
    const active = and(eq(interviews.userId, userId), eq(interviews.status, 'active'));
    return (await this.db.$count(interviews, active)) > 0;
  }

  /** The latest questions asked for a role, so the next interview can avoid them. */
  async recentQuestions(userId: string, roleId: string): Promise<string[]> {
    const rows = await this.db
      .select({ text: interviewQuestions.text })
      .from(interviewQuestions)
      .innerJoin(interviews, eq(interviews.id, interviewQuestions.interviewId))
      .where(and(eq(interviews.userId, userId), eq(interviews.roleId, roleId)))
      .orderBy(desc(interviews.createdAt), asc(interviewQuestions.position))
      .limit(INTERVIEW_LIMITS.questionsToAvoid);
    return rows.map(({ text }) => text);
  }

  /** Returns undefined when the person already has an interview in progress. */
  async create(
    tx: DatabaseExecutor,
    reservation: Reservation,
    input: Pick<InterviewRow, 'roleId' | 'kind' | 'simulated'> & {
      questions: NewQuestion[];
      opening: string;
    },
  ): Promise<string | undefined> {
    const { userId, orgId, reservationId } = reservation;
    const { roleId, kind, simulated, questions, opening } = input;
    const [row] = await tx
      .insert(interviews)
      .values({ userId, orgId, reservationId, roleId, kind, simulated })
      .onConflictDoNothing()
      .returning({ id: interviews.id });
    if (!row) return undefined;
    const shared = { userId, orgId, interviewId: row.id };
    await tx
      .insert(interviewQuestions)
      .values(questions.map((question, position) => ({ ...question, ...shared, position })));
    await tx.insert(interviewTurns).values({
      ...shared,
      position: 0,
      questionIndex: 0,
      speaker: 'interviewer',
      text: opening,
    });
    return row.id;
  }

  /**
   * Saves an answer with the interviewer's reply, or neither. Returns false when
   * the interview has moved on since `record` was read.
   */
  async addTurns({ interview, turns }: InterviewRecord, next: NextTurn): Promise<boolean> {
    const { userId, orgId, id: interviewId, questionIndex } = interview;
    const shared = { userId, orgId, interviewId };
    return this.db.transaction(async (tx) => {
      // Locks the row first, so an interview being ended or deleted can't gain a turn.
      const [current] = await tx
        .select({ status: interviews.status })
        .from(interviews)
        .where(eq(interviews.id, interviewId))
        .for('update');
      if (current?.status !== 'active') return false;
      const inserted = await tx
        .insert(interviewTurns)
        .values([
          {
            ...shared,
            position: turns.length,
            questionIndex,
            speaker: 'candidate',
            ...next.answer,
            submissionId: next.submissionId,
          },
          {
            ...shared,
            position: turns.length + 1,
            questionIndex: next.reply.questionIndex,
            speaker: 'interviewer',
            text: next.reply.text,
          },
        ])
        .onConflictDoNothing()
        .returning({ id: interviewTurns.id });
      if (inserted.length === 0) return false;
      const { questionIndex: nextIndex, followUps } = next.reply;
      await tx
        .update(interviews)
        .set({
          questionIndex: nextIndex,
          followUps,
          ...(next.finished && {
            status: 'scoring' as const,
            endedAt: sql`now()`,
            scoringStartedAt: sql`now()`,
          }),
        })
        .where(eq(interviews.id, interviewId));
      return true;
    });
  }

  /** Moves an interview on to scoring. Returns false when it was not in the expected state. */
  async startScoring(
    executor: DatabaseExecutor,
    { id, from, reservationId }: { id: string; from: 'active' | 'failed'; reservationId?: string },
  ): Promise<boolean> {
    const rows = await executor
      .update(interviews)
      .set({
        status: 'scoring',
        endedAt: sql`coalesce(${interviews.endedAt}, now())`,
        scoringStartedAt: sql`now()`,
        ...(reservationId && { reservationId }),
      })
      .where(and(eq(interviews.id, id), eq(interviews.status, from)))
      .returning({ id: interviews.id });
    return rows.length > 0;
  }

  async markFailed(executor: DatabaseExecutor, id: string): Promise<InterviewRow | undefined> {
    const [row] = await executor
      .update(interviews)
      .set({ status: 'failed' })
      .where(and(eq(interviews.id, id), eq(interviews.status, 'scoring')))
      .returning();
    return row;
  }

  /** Deletes by interview or by role, and returns what was deleted so held credits can go back. */
  delete(
    executor: DatabaseExecutor,
    userId: string,
    by: { id: string } | { roleId: string },
  ): Promise<InterviewRow[]> {
    const target = 'id' in by ? eq(interviews.id, by.id) : eq(interviews.roleId, by.roleId);
    return executor
      .delete(interviews)
      .where(and(eq(interviews.userId, userId), target))
      .returning();
  }

  /** The first finished interview for the role in which every question was asked. */
  private async baseline({ userId, roleId }: InterviewRow): Promise<InterviewRecord | undefined> {
    const lastQuestion = this.db
      .select({ position: sql`max(${interviewQuestions.position})` })
      .from(interviewQuestions)
      .where(eq(interviewQuestions.interviewId, interviews.id));
    const [first] = await this.db
      .select({ id: interviews.id })
      .from(interviews)
      .where(
        and(
          eq(interviews.userId, userId),
          eq(interviews.roleId, roleId),
          eq(interviews.status, 'done'),
          sql`${interviews.overall} is not null`,
          sql`${interviews.questionIndex} = (${lastQuestion})`,
        ),
      )
      .orderBy(asc(interviews.createdAt))
      .limit(1);
    return first && this.find(userId, first.id);
  }

  private async records(userId: string, ids: string[]): Promise<InterviewRecord[]> {
    if (ids.length === 0) return [];
    const [rows, questions, turns] = await Promise.all([
      this.db
        .select({ interview: interviews, role: targetRoles })
        .from(interviews)
        .innerJoin(targetRoles, eq(targetRoles.id, interviews.roleId))
        .where(and(eq(interviews.userId, userId), inArray(interviews.id, ids)))
        .orderBy(desc(interviews.createdAt)),
      this.db
        .select()
        .from(interviewQuestions)
        .where(
          and(eq(interviewQuestions.userId, userId), inArray(interviewQuestions.interviewId, ids)),
        )
        .orderBy(asc(interviewQuestions.position)),
      this.db
        .select()
        .from(interviewTurns)
        .where(and(eq(interviewTurns.userId, userId), inArray(interviewTurns.interviewId, ids)))
        .orderBy(asc(interviewTurns.position)),
    ]);
    return rows.map(({ interview, role }) => ({
      interview,
      role,
      questions: questions.filter(({ interviewId }) => interviewId === interview.id),
      turns: turns.filter(({ interviewId }) => interviewId === interview.id),
    }));
  }
}

/** Where a credit reservation stands for an interview row, for settling it. */
export const reservationOf = (
  { userId, orgId, reservationId }: Owner & { reservationId: string },
  credits: number,
): Reservation => ({ userId, orgId, reservationId, credits });
