import { Inject, Injectable } from '@nestjs/common';
import { interviewMoveRequest, interviewPlanRequest, type StructuredRequest } from '@sanvad/ai';
import type { AnswerInterview, Interview, StartInterview } from '@sanvad/contracts';
import type { DatabaseExecutor } from '@sanvad/db';
import {
  canAfford,
  canFollowUp,
  CLOSING_LINE,
  INTERVIEW_LIMITS,
  MOCK_INTERVIEW_COST_CREDITS,
  nextQuestionLine,
  openingLine,
  SKIP_LINE,
} from '@sanvad/domain';
import {
  AiService,
  AppError,
  CreditsService,
  JobQueue,
  LOGGER,
  type AiResult,
  type Logger,
  type Owner,
} from '@sanvad/server';
import { PreparationRepository } from '../preparation/preparation.repository.js';
import { ProfileRepository } from '../profile/profile.repository.js';
import {
  InterviewRepository,
  reservationOf,
  type InterviewRecord,
  type NextTurn,
} from './interview.repository.js';

const notFound = () => new AppError('NOT_FOUND', 'That interview was not found.');
const ended = () => new AppError('VALIDATION_FAILED', 'This interview has already ended.');
const COST = MOCK_INTERVIEW_COST_CREDITS;

/**
 * Runs mock interviews. Answers are only collected here; the worker scores them
 * together at the end, so the conversation never waits for an assessment.
 *
 * Credits: the whole cost is held at the start. The worker charges for the
 * questions it scored and gives back the rest. Failing to score, or deleting an
 * unfinished interview, gives everything back.
 */
@Injectable()
export class InterviewService {
  constructor(
    @Inject(InterviewRepository) private readonly repository: InterviewRepository,
    @Inject(PreparationRepository) private readonly preparation: PreparationRepository,
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(AiService) private readonly ai: AiService,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async start(owner: Owner, { roleId, kind }: StartInterview): Promise<Interview> {
    await this.assertConsent(owner);
    const [role, profile, hasActive, balance, alreadyAsked] = await Promise.all([
      this.preparation.role(owner.userId, roleId),
      this.profiles.find(owner.userId),
      this.repository.hasActive(owner.userId),
      this.credits.balance(owner.userId),
      this.repository.recentQuestions(owner.userId, roleId),
    ]);
    if (!role) throw new AppError('NOT_FOUND', 'That role was not found.');
    if (hasActive) throw alreadyActive();
    // Checked again when the credits are held. This saves writing questions for nothing.
    if (!canAfford(balance, COST)) {
      throw new AppError(
        'INSUFFICIENT_CREDITS',
        `A mock interview needs ${COST} credits, and you have ${balance}.`,
      );
    }
    const { output, simulated } = await this.ask(
      interviewPlanRequest({ role, profile, kind, alreadyAsked }),
      owner,
    );
    const questions = output.questions
      .map((question) => ({
        ...question,
        kind: kind === 'mixed' ? question.kind : kind,
        text: question.text.trim().slice(0, INTERVIEW_LIMITS.questionMaxChars),
      }))
      .filter(({ text }) => text !== '')
      .slice(0, INTERVIEW_LIMITS.questions);
    const [first] = questions;
    if (!first || questions.length < INTERVIEW_LIMITS.questions) {
      throw new AppError('AI_UNAVAILABLE', 'We could not write the questions. Please try again.');
    }
    const id = await this.repository.transaction(async (tx) => {
      const reservation = await this.credits.reserve(tx, owner, {
        credits: COST,
        reason: 'Mock interview',
      });
      const created = await this.repository.create(tx, reservation, {
        roleId,
        kind,
        simulated,
        questions,
        opening: `${openingLine(role.title, questions.length)}\n\n${first.text}`,
      });
      // Throwing undoes the credit hold as well.
      if (!created) throw alreadyActive();
      return created;
    });
    return this.get(owner, id);
  }

  async get(owner: Owner, id: string): Promise<Interview> {
    return this.repository.view(await this.record(owner, id));
  }

  async answer(owner: Owner, id: string, input: AnswerInterview): Promise<Interview> {
    await this.assertConsent(owner);
    const record = await this.record(owner, id);
    if (hasAnswer(record, input.submissionId)) return this.repository.view(record);
    if (record.interview.status !== 'active') throw ended();
    const next = await this.nextTurn(owner, record, input);
    if (await this.repository.addTurns(record, next)) {
      if (next.finished) await this.queueScoring(id);
      return this.get(owner, id);
    }
    // Something else changed the interview first. If it was this same answer, all is well.
    const latest = await this.record(owner, id);
    if (hasAnswer(latest, input.submissionId)) return this.repository.view(latest);
    if (latest.interview.status !== 'active') throw ended();
    throw new AppError('ATTEMPT_IN_PROGRESS', 'Another answer was sent first. Reload the page.');
  }

  /** Ends an interview early, or tries again to score one that failed. */
  async finish(owner: Owner, id: string): Promise<Interview> {
    await this.assertConsent(owner);
    const { interview, turns } = await this.record(owner, id);
    if (interview.status === 'active') {
      if (!turns.some(({ speaker, skipped }) => speaker === 'candidate' && !skipped)) {
        throw new AppError('VALIDATION_FAILED', 'Answer at least one question to get a report.');
      }
      const started = await this.repository.transaction((tx) =>
        this.repository.startScoring(tx, { id, from: 'active' }),
      );
      if (started) await this.queueScoring(id);
    }
    if (interview.status === 'failed') {
      await this.repository.transaction(async (tx) => {
        const { reservationId } = await this.credits.reserve(tx, owner, {
          credits: COST,
          reason: 'Mock interview',
        });
        // Undoes the credit hold when another request got here first.
        if (!(await this.repository.startScoring(tx, { id, from: 'failed', reservationId })))
          throw ended();
      });
      await this.queueScoring(id);
    }
    return this.get(owner, id);
  }

  async delete(owner: Owner, id: string): Promise<void> {
    const deleted = await this.repository.transaction((tx) => this.deleteAll(tx, owner, { id }));
    if (deleted === 0) throw notFound();
  }

  /** Deletes a role together with its interviews, and gives back any credits they hold. */
  deleteRole(owner: Owner, roleId: string): Promise<boolean> {
    return this.repository.transaction(async (tx) => {
      if (!(await this.preparation.lockRole(tx, owner.userId, roleId))) return false;
      await this.deleteAll(tx, owner, { roleId });
      await this.preparation.deleteRole(tx, owner.userId, roleId);
      return true;
    });
  }

  private async deleteAll(
    tx: DatabaseExecutor,
    owner: Owner,
    by: { id: string } | { roleId: string },
  ): Promise<number> {
    const deleted = await this.repository.delete(tx, owner.userId, by);
    for (const interview of deleted) {
      if (interview.status !== 'active' && interview.status !== 'scoring') continue;
      await this.credits.release(reservationOf(interview, COST), tx, 'Interview cancelled');
    }
    return deleted.length;
  }

  private async nextTurn(
    owner: Owner,
    { interview, questions, turns, role }: InterviewRecord,
    { submissionId, answer }: AnswerInterview,
  ): Promise<NextTurn> {
    const { questionIndex, followUps } = interview;
    const question = questions[questionIndex];
    if (!question) throw new Error('Interview points at a question it does not have');
    const said = { text: answer ?? SKIP_LINE, skipped: answer === null };
    if (answer !== null && canFollowUp(interview)) {
      const { output } = await this.ask(
        interviewMoveRequest({
          role,
          question,
          turns: [
            ...turns.filter((turn) => turn.questionIndex === questionIndex),
            { speaker: 'candidate', text: answer },
          ],
        }),
        owner,
        interview.id,
      );
      const text = output.say.trim().slice(0, INTERVIEW_LIMITS.followUpMaxChars);
      if (output.move !== 'move_on' && text !== '') {
        const reply = { text, questionIndex, followUps: followUps + 1 };
        return { submissionId, answer: said, reply, finished: false };
      }
    }
    const next = questions[questionIndex + 1];
    return {
      submissionId,
      answer: said,
      reply: next
        ? {
            text: nextQuestionLine(next.position, next.text),
            questionIndex: next.position,
            followUps: 0,
          }
        : { text: CLOSING_LINE, questionIndex, followUps },
      finished: !next,
    };
  }

  /** If the job can't be queued nobody would ever score it, so the credits go back at once. */
  private async queueScoring(id: string): Promise<void> {
    try {
      await this.jobs.scoreInterview(id);
    } catch (error) {
      this.logger.error({ err: error, interviewId: id }, 'Could not queue interview scoring');
      await this.repository.transaction(async (tx) => {
        const failed = await this.repository.markFailed(tx, id);
        if (failed) await this.credits.release(reservationOf(failed, COST), tx);
      });
    }
  }

  private async record(owner: Owner, id: string): Promise<InterviewRecord> {
    const record = await this.repository.find(owner.userId, id);
    if (!record) throw notFound();
    return record;
  }

  private async assertConsent(owner: Owner): Promise<void> {
    if (await this.profiles.hasConsent(owner.userId, 'ai_processing')) return;
    throw new AppError('CONSENT_REQUIRED', 'Please agree to AI processing first.');
  }

  private async ask<Output>(
    request: StructuredRequest<Output>,
    owner: Owner,
    subjectId?: string,
  ): Promise<AiResult<Output>> {
    const ticket = await this.ai.admit(request, owner);
    return this.ai.run(request, ticket, subjectId ? { subjectId } : {});
  }
}

const alreadyActive = () =>
  new AppError('VALIDATION_FAILED', 'Finish or end the interview you have in progress first.');

const hasAnswer = ({ turns }: InterviewRecord, submissionId: string): boolean =>
  turns.some((turn) => turn.submissionId === submissionId);
