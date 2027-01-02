import { Inject, Injectable } from '@nestjs/common';
import {
  interviewDebriefRequest,
  interviewScoringRequest,
  toQuestionEvaluation,
  type DebriefInput,
  type StructuredRequest,
} from '@sanvad/ai';
import type { InterviewNarrative, QuestionEvaluation } from '@sanvad/contracts';
import { schema, type Database } from '@sanvad/db';
import {
  MOCK_INTERVIEW_COST_CREDITS,
  questionResults,
  questionStatus,
  summarizeInterview,
} from '@sanvad/domain';
import {
  AiService,
  AppError,
  CreditsService,
  DATABASE,
  LOGGER,
  type AiResult,
  type Logger,
  type Owner,
  type Reservation,
} from '@sanvad/server';
import { and, asc, eq } from 'drizzle-orm';

const { interviewQuestions, interviews, interviewTurns, profiles, targetRoles } = schema;

/** Kept low because each call holds its worst-case cost against the person's daily limit. */
const QUESTIONS_AT_ONCE = 2;
const MAX_POINTS = 3;

type Interview = typeof interviews.$inferSelect;
type Question = typeof interviewQuestions.$inferSelect;
type Turn = typeof interviewTurns.$inferSelect;
type Loaded = {
  interview: Interview;
  role: typeof targetRoles.$inferSelect;
  profile: typeof profiles.$inferSelect | null;
  questions: Question[];
  turns: Turn[];
};

const reservationOf = ({ userId, orgId, reservationId }: Interview): Reservation => ({
  userId,
  orgId,
  reservationId,
  credits: MOCK_INTERVIEW_COST_CREDITS,
});

/**
 * Scores a finished interview and writes its report. Each question is saved as
 * soon as it is scored, so trying again only repeats what is missing.
 */
@Injectable()
export class InterviewScorer {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AiService) private readonly ai: AiService,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async score(interviewId: string): Promise<'scored' | 'nothing_to_do'> {
    const loaded = await this.load(interviewId);
    if (loaded?.interview.status !== 'scoring') return 'nothing_to_do';
    const { interview, role, turns } = loaded;
    const questions = await this.scoreQuestions(loaded);

    const { dimensions, overall } = summarizeInterview(questionResults(questions, turns));
    const statuses = questions.map((question) => questionStatus(question, turns));
    const narrative = await this.debrief(interview, {
      roleTitle: role.title,
      overall,
      dimensions,
      skipped: statuses.filter((status) => status === 'skipped').length,
      questions: questions.flatMap(({ text, evaluation }) =>
        evaluation
          ? { question: text, worked: evaluation.worked, missing: evaluation.missing }
          : [],
      ),
    });
    const used = statuses.filter((status) => status === 'scored').length;
    return this.complete(interview, { narrative, overall, used });
  }

  /** Called after the last try. The person gets their credits back and can ask again. */
  async giveUp(interviewId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [failed] = await tx
        .update(interviews)
        .set({ status: 'failed' })
        .where(and(eq(interviews.id, interviewId), eq(interviews.status, 'scoring')))
        .returning();
      if (failed) await this.credits.release(reservationOf(failed), tx);
    });
  }

  private async scoreQuestions(loaded: Loaded): Promise<Question[]> {
    const { questions, turns } = loaded;
    const scored = [...questions];
    const waiting = questions.filter(
      (question) => questionStatus(question, turns) === 'not_scored',
    );
    for (let start = 0; start < waiting.length; start += QUESTIONS_AT_ONCE) {
      const batch = waiting.slice(start, start + QUESTIONS_AT_ONCE);
      // Settled, not raced: a failure must not cut short the save of its neighbour.
      const results = await Promise.allSettled(
        batch.map(async (question) => {
          const evaluation = await this.scoreQuestion(loaded, question);
          scored[question.position] = { ...question, evaluation };
        }),
      );
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) throw failure.reason;
    }
    return scored;
  }

  /** Null when the model declined the text. That question is then left out and not charged. */
  private async scoreQuestion(
    { interview, role, profile, turns }: Loaded,
    question: Question,
  ): Promise<QuestionEvaluation | null> {
    const conversation = turns.filter(({ questionIndex }) => questionIndex === question.position);
    try {
      const { output } = await this.ask(
        interviewScoringRequest({ role, profile, question, turns: conversation }),
        interview,
      );
      const evaluation = toQuestionEvaluation(output, {
        kind: question.kind,
        answers: conversation
          .filter(({ speaker, skipped }) => speaker === 'candidate' && !skipped)
          .map(({ text }) => text),
        background: profile
          ? [
              profile.yearsOfExperience,
              profile.experienceSummary,
              profile.projects,
              profile.education,
            ].join('\n')
          : '',
      });
      if (!evaluation) throw new AppError('AI_UNAVAILABLE', 'The assessment missed a score.');
      await this.db
        .update(interviewQuestions)
        .set({ evaluation })
        .where(eq(interviewQuestions.id, question.id));
      return evaluation;
    } catch (error) {
      if (error instanceof AppError && error.code === 'AI_DECLINED') return null;
      throw error;
    }
  }

  /** The scores matter more than the summary, so a failed summary never blocks the report. */
  private async debrief(interview: Interview, input: DebriefInput): Promise<InterviewNarrative> {
    if (input.questions.length > 0) {
      try {
        const { output } = await this.ask(interviewDebriefRequest(input), interview);
        return {
          headline: output.headline.trim(),
          strengths: output.strengths.slice(0, MAX_POINTS),
          fixFirst: output.fixFirst.slice(0, MAX_POINTS),
          nextSteps: output.nextSteps.slice(0, MAX_POINTS),
        };
      } catch (error) {
        this.logger.warn({ err: error, interviewId: interview.id }, 'Interview debrief failed');
      }
    }
    return {
      headline:
        input.questions.length > 0
          ? 'Here is how each answer went.'
          : 'There were no answers to score this time.',
      strengths: input.questions
        .map(({ worked }) => worked)
        .filter(Boolean)
        .slice(0, MAX_POINTS),
      fixFirst: input.questions.flatMap(({ missing }) => missing.slice(0, 1)).slice(0, MAX_POINTS),
      nextSteps: [],
    };
  }

  /** Saves the report and settles the credits together. */
  private async complete(
    interview: Interview,
    result: { narrative: InterviewNarrative; overall: number | null; used: number },
  ): Promise<'scored' | 'nothing_to_do'> {
    return this.db.transaction(async (tx) => {
      const { narrative, overall, used } = result;
      const [done] = await tx
        .update(interviews)
        .set({ status: 'done', narrative, overall })
        .where(
          and(
            eq(interviews.id, interview.id),
            eq(interviews.status, 'scoring'),
            // A later try holds new credits, and only that try may settle them.
            eq(interviews.reservationId, interview.reservationId),
          ),
        )
        .returning({ id: interviews.id });
      if (!done) return 'nothing_to_do';
      const reservation = reservationOf(interview);
      if (used === 0) {
        await this.credits.release(reservation, tx, 'No interview answers were scored');
      } else {
        await this.credits.commit(reservation, tx, {
          reason: 'Mock interview scored',
          unused: {
            credits: reservation.credits - used,
            reason: 'Interview questions not scored',
          },
        });
      }
      return 'scored';
    });
  }

  private async ask<Output>(
    request: StructuredRequest<Output>,
    { userId, orgId, id }: Owner & { id: string },
  ): Promise<AiResult<Output>> {
    const ticket = await this.ai.admit(request, { userId, orgId });
    return this.ai.run(request, ticket, { subjectId: id });
  }

  private async load(interviewId: string): Promise<Loaded | undefined> {
    const [row] = await this.db
      .select({ interview: interviews, role: targetRoles, profile: profiles })
      .from(interviews)
      .innerJoin(targetRoles, eq(targetRoles.id, interviews.roleId))
      .leftJoin(profiles, eq(profiles.userId, interviews.userId))
      .where(eq(interviews.id, interviewId));
    if (!row) return undefined;
    const [questions, turns] = await Promise.all([
      this.db
        .select()
        .from(interviewQuestions)
        .where(eq(interviewQuestions.interviewId, interviewId))
        .orderBy(asc(interviewQuestions.position)),
      this.db
        .select()
        .from(interviewTurns)
        .where(eq(interviewTurns.interviewId, interviewId))
        .orderBy(asc(interviewTurns.position)),
    ]);
    return { ...row, questions, turns };
  }
}
