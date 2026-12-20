import { Inject, Injectable, type BeforeApplicationShutdown } from '@nestjs/common';
import { practiceFeedbackRequest, type PracticeFeedback, type StructuredRequest } from '@sanvad/ai';
import {
  partialFeedbackSchema,
  type Attempt,
  type Evaluation,
  type PracticeStreamEvent,
  type SubmitAnswer as Submission,
} from '@sanvad/contracts';
import { EVALUATION_COST_CREDITS, overallScore, scoreBand } from '@sanvad/domain';
import {
  AiService,
  AppError,
  CreditsService,
  LOGGER,
  parsePartial,
  type AiTicket,
  type Logger,
  type Owner,
  type Reservation,
} from '@sanvad/server';
import { toAppError, toErrorBody } from '../http/error-response.js';
import { ProfileRepository } from '../profile/profile.repository.js';
import {
  PracticeRepository,
  toAttempt,
  type AttemptRecord,
  type QuestionRecord,
} from './practice.repository.js';

type Evaluating = {
  kind: 'evaluate';
  attemptId: string;
  question: QuestionRecord;
  request: StructuredRequest<PracticeFeedback>;
  reservation: Reservation;
  ticket: AiTicket;
};
type Replay = { kind: 'replay'; attempt: Attempt; creditBalance: number };
export type PreparedSubmission = Evaluating | Replay;
export type Emit = (event: PracticeStreamEvent) => void;

const PARTIAL_INTERVAL_MS = 100;

/**
 * Evaluates one answer. `prepare` does everything that can be refused, so those
 * failures are ordinary HTTP errors; `run` then streams the feedback.
 *
 * Credits: one is reserved with the attempt, committed with the result, and
 * released on any failure. Sending a submission id again never charges twice.
 */
@Injectable()
export class SubmitAnswer implements BeforeApplicationShutdown {
  private readonly running = new Set<Promise<void>>();

  constructor(
    @Inject(PracticeRepository) private readonly practice: PracticeRepository,
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(AiService) private readonly ai: AiService,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async prepare(owner: Owner, input: Submission): Promise<PreparedSubmission> {
    const [consented, question] = await Promise.all([
      this.profiles.hasConsent(owner.userId, 'ai_processing'),
      this.practice.findQuestion(input.questionId),
    ]);
    if (!consented) {
      throw new AppError(
        'CONSENT_REQUIRED',
        'Please agree to AI feedback before submitting an answer.',
      );
    }
    if (!question) throw new AppError('NOT_FOUND', 'That question is no longer available.');
    await this.assertRetryTarget(owner, input);

    const opened = await this.openAndReserve(owner, input);
    if (opened.kind === 'done') {
      return {
        kind: 'replay',
        attempt: toAttempt(opened.attempt, question),
        creditBalance: await this.credits.balance(owner.userId),
      };
    }
    const { reservation } = opened;
    const attemptId = opened.attempt.id;
    try {
      const profile = await this.profiles.find(owner.userId);
      const request = practiceFeedbackRequest({ question, answer: input.answer, profile });
      const ticket = await this.ai.admit(request, owner);
      return { kind: 'evaluate', attemptId, question, request, reservation, ticket };
    } catch (error) {
      await this.abandon(attemptId, reservation);
      throw error;
    }
  }

  /**
   * Streams feedback until the attempt is settled. It never rejects, and it
   * finishes even if the listener goes away: the result is stored, and the same
   * submission id fetches it later.
   */
  run(prepared: PreparedSubmission, emit: Emit, requestId: string): Promise<void> {
    if (prepared.kind === 'replay') {
      emit({ type: 'completed', attempt: prepared.attempt, creditBalance: prepared.creditBalance });
      return Promise.resolve();
    }
    const work = this.evaluate(prepared, emit, requestId).finally(() => this.running.delete(work));
    this.running.add(work);
    return work;
  }

  /** Lets evaluations finish during a deploy, before the connections close. */
  async beforeApplicationShutdown(): Promise<void> {
    await Promise.allSettled(this.running);
  }

  private async assertRetryTarget(owner: Owner, input: Submission): Promise<void> {
    if (!input.retryOfAttemptId) return;
    const original = await this.practice.findAttempt(owner.userId, input.retryOfAttemptId);
    if (original?.question.id !== input.questionId) {
      throw new AppError('NOT_FOUND', 'The attempt you are retrying was not found.');
    }
  }

  private openAndReserve(
    owner: Owner,
    input: Submission,
  ): Promise<
    | { kind: 'done'; attempt: AttemptRecord }
    | { kind: 'reserved'; attempt: AttemptRecord; reservation: Reservation }
  > {
    return this.practice.transaction(async (tx) => {
      const { attempt, created } = await this.practice.openAttempt(tx, owner, input);
      if (!created) {
        assertSameSubmission(attempt, input);
        if (attempt.status === 'evaluated') return { kind: 'done', attempt };
        if (attempt.status === 'pending') {
          throw new AppError('ATTEMPT_IN_PROGRESS', 'This answer is still being evaluated.', {
            retryAfterSeconds: 5,
          });
        }
      }
      const reservation = await this.credits.reserve(tx, owner, {
        credits: EVALUATION_COST_CREDITS,
        reason: 'Practice answer',
      });
      await this.practice.markPending(tx, attempt.id, reservation.reservationId);
      return { kind: 'reserved', attempt, reservation };
    });
  }

  private async evaluate(prepared: Evaluating, emit: Emit, requestId: string): Promise<void> {
    const { attemptId, question, request, reservation, ticket } = prepared;
    emit({ type: 'started', attemptId });
    try {
      const result = await this.ai.run(request, ticket, {
        subjectId: attemptId,
        onText: partialEmitter(emit),
      });
      const evaluation = toEvaluation(result.output, result.simulated);
      const { record, creditBalance } = await this.practice.transaction(async (tx) => {
        const completed = await this.practice.complete(
          tx,
          { attemptId, reservationId: reservation.reservationId },
          evaluation,
        );
        await this.credits.commit(reservation, tx);
        return {
          record: completed,
          creditBalance: await this.credits.balance(reservation.userId, tx),
        };
      });
      emit({ type: 'completed', attempt: toAttempt(record, question), creditBalance });
    } catch (thrown) {
      const error = toAppError(thrown);
      if (error.code === 'INTERNAL')
        this.logger.error({ err: thrown, requestId, attemptId }, 'Evaluation failed');
      await this.abandon(attemptId, reservation);
      emit({ type: 'failed', error: toErrorBody(error, requestId).error });
    }
  }

  /** Returns the credit. If this fails too, the worker's recovery job does it later. */
  private async abandon(attemptId: string, reservation: Reservation): Promise<void> {
    try {
      await this.practice.transaction(async (tx) => {
        const failed = await this.practice.fail(tx, {
          attemptId,
          reservationId: reservation.reservationId,
        });
        if (failed) await this.credits.release(reservation, tx);
      });
    } catch (error) {
      this.logger.error(
        { err: error, attemptId },
        'Could not release a reservation; the worker will recover it',
      );
    }
  }
}

function assertSameSubmission(attempt: AttemptRecord, input: Submission): void {
  if (attempt.questionId !== input.questionId || attempt.answer !== input.answer) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'This submission was already used for a different answer.',
    );
  }
}

function toEvaluation({ scores, ...feedback }: PracticeFeedback, simulated: boolean): Evaluation {
  const overall = overallScore(scores);
  return { ...feedback, scores, overall, band: scoreBand(overall), simulated };
}

/** Sends readable partial feedback at a steady pace instead of once per token. */
function partialEmitter(emit: Emit): (snapshot: string) => void {
  let lastSentAt = 0;
  return (snapshot) => {
    const now = Date.now();
    if (now - lastSentAt < PARTIAL_INTERVAL_MS) return;
    const feedback = parsePartial(partialFeedbackSchema, snapshot);
    if (!feedback || Object.keys(feedback).length === 0) return;
    lastSentAt = now;
    emit({ type: 'partial', feedback });
  };
}
