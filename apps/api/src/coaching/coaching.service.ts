import { Inject, Injectable } from '@nestjs/common';
import {
  backgroundText,
  coachingPlanRequest,
  interviewScoringRequest,
  toQuestionEvaluation,
  type StructuredRequest,
} from '@sanvad/ai';
import type {
  AnswerCoaching,
  CoachingSession,
  QuestionEvaluation,
  StartCoaching,
} from '@sanvad/contracts';
import {
  canAfford,
  COACHED_ANSWER_COST_CREDITS,
  COACHING_LIMITS,
  INTERVIEW_LIMITS,
  type StudyTopic,
} from '@sanvad/domain';
import { AiService, AppError, CreditsService, type AiResult, type Owner } from '@sanvad/server';
import { InterviewRepository } from '../interview/interview.repository.js';
import { PreparationRepository } from '../preparation/preparation.repository.js';
import { ProfileRepository } from '../profile/profile.repository.js';
import {
  CoachingRepository,
  toCoachingSession,
  type CoachingRecord,
} from './coaching.repository.js';

const notFound = () => new AppError('NOT_FOUND', 'That practice session was not found.');
const movedOn = () =>
  new AppError('VALIDATION_FAILED', 'This practice has moved on. Reload the page.');
const alreadyActive = () =>
  new AppError('VALIDATION_FAILED', 'Finish or end the practice you have in progress first.');

/**
 * Coached practice for one role: feedback after every answer, hints, and as many
 * tries as the person likes. A retest is the same with one topic and no hints.
 *
 * Credits: an answer is charged in the transaction that stores its feedback. No
 * credit is held while the model works, so nothing needs giving back if it fails.
 */
@Injectable()
export class CoachingService {
  constructor(
    @Inject(CoachingRepository) private readonly repository: CoachingRepository,
    @Inject(InterviewRepository) private readonly interviews: InterviewRepository,
    @Inject(PreparationRepository) private readonly preparation: PreparationRepository,
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(AiService) private readonly ai: AiService,
  ) {}

  async start(owner: Owner, { roleId, kind, topic }: StartCoaching): Promise<CoachingSession> {
    await this.assertConsent(owner);
    const [role, profile, hasActive, asked, practised] = await Promise.all([
      this.preparation.role(owner.userId, roleId),
      this.profiles.find(owner.userId),
      this.repository.hasActive(owner.userId),
      this.interviews.recentQuestions(owner.userId, roleId),
      this.repository.recentQuestions(owner.userId, roleId),
    ]);
    if (!role) throw new AppError('NOT_FOUND', 'That role was not found.');
    if (hasActive) throw alreadyActive();
    await this.assertCanPay(owner);
    const count = topic ? COACHING_LIMITS.retestQuestions : COACHING_LIMITS.questions;
    const { output, simulated } = await this.ask(
      coachingPlanRequest({
        role,
        profile,
        kind,
        count,
        alreadyAsked: [...practised, ...asked],
        retest: topic && { topic, gaps: await this.gapsIn(owner.userId, roleId, topic) },
      }),
      owner,
    );
    const questions = output.questions
      .map((question) => ({
        ...question,
        kind: topic || kind === 'mixed' ? question.kind : kind,
        topic: topic ?? question.topic,
        text: question.text.trim().slice(0, INTERVIEW_LIMITS.questionMaxChars),
        hint: question.hint.trim().slice(0, COACHING_LIMITS.hintMaxChars),
      }))
      .filter(({ text }) => text !== '')
      .slice(0, count);
    if (questions.length < count) {
      throw new AppError('AI_UNAVAILABLE', 'We could not write the questions. Please try again.');
    }
    const id = await this.repository.create(owner, {
      roleId,
      kind: topic ? 'mixed' : kind,
      topic,
      simulated,
      questions,
    });
    if (!id) throw alreadyActive();
    return this.get(owner, id);
  }

  async get(owner: Owner, id: string): Promise<CoachingSession> {
    return toCoachingSession(await this.record(owner, id));
  }

  async answer(owner: Owner, id: string, input: AnswerCoaching): Promise<CoachingSession> {
    await this.assertConsent(owner);
    const record = await this.record(owner, id);
    if (record.answers.some(({ submissionId }) => submissionId === input.submissionId)) {
      return toCoachingSession(record);
    }
    assertCurrent(record, input.questionNumber);
    await this.assertCanPay(owner);
    const evaluation = await this.evaluate(owner, record, input.answer);
    await this.repository.transaction(async (tx) => {
      const session = await this.repository.lock(tx, id);
      if (!session) throw notFound();
      const { submissionId, answer: text } = input;
      // The same answer sent twice is scored twice at worst, but stored and charged once.
      const unchanged =
        session.status === 'active' && session.questionIndex === input.questionNumber - 1;
      if (!unchanged) throw movedOn();
      if (!(await this.repository.addAnswer(tx, session, { text, evaluation, submissionId })))
        return;
      const reservation = await this.credits.reserve(tx, owner, {
        credits: COACHED_ANSWER_COST_CREDITS,
        reason: 'Coached practice answer',
      });
      await this.credits.commit(reservation, tx);
    });
    return this.get(owner, id);
  }

  async hint(owner: Owner, id: string, questionNumber: number): Promise<CoachingSession> {
    const record = await this.record(owner, id);
    assertCurrent(record, questionNumber);
    if (record.session.topic) {
      throw new AppError('VALIDATION_FAILED', 'There are no hints in a retest.');
    }
    await this.repository.showHint(id, questionNumber - 1);
    return this.get(owner, id);
  }

  /** Leaves a question. Asking again after it has been left changes nothing. */
  async next(owner: Owner, id: string, questionNumber: number): Promise<CoachingSession> {
    const { questions } = await this.record(owner, id);
    await this.repository.moveOn(id, {
      from: questionNumber - 1,
      last: questionNumber === questions.length,
    });
    return this.get(owner, id);
  }

  async finish(owner: Owner, id: string): Promise<CoachingSession> {
    await this.record(owner, id);
    await this.repository.finish(id);
    return this.get(owner, id);
  }

  async delete(owner: Owner, id: string): Promise<void> {
    if (!(await this.repository.delete(owner.userId, id))) throw notFound();
  }

  /** Scored exactly like a mock interview answer, so the two can be compared. */
  private async evaluate(
    owner: Owner,
    { session, role, questions }: CoachingRecord,
    answer: string,
  ): Promise<QuestionEvaluation> {
    const question = questions[session.questionIndex];
    if (!question) throw new Error('Practice points at a question it does not have');
    const profile = await this.profiles.find(owner.userId);
    const { output } = await this.ask(
      interviewScoringRequest({
        role,
        profile,
        question,
        turns: [
          { speaker: 'interviewer', text: question.text },
          { speaker: 'candidate', text: answer },
        ],
      }),
      owner,
      session.id,
    );
    const evaluation = toQuestionEvaluation(output, {
      kind: question.kind,
      answers: [answer],
      background: backgroundText(profile),
    });
    if (!evaluation) {
      throw new AppError(
        'AI_UNAVAILABLE',
        'We could not score this answer. You have not been charged; please try again.',
      );
    }
    return evaluation;
  }

  /** What the person's interviews said was missing on a topic, latest first. */
  private async gapsIn(userId: string, roleId: string, topic: StudyTopic): Promise<string[]> {
    const labels = (await this.interviews.finished(userId))
      .filter(({ role }) => role.id === roleId)
      .reverse()
      .flatMap(({ questions }) => questions.flatMap(({ evaluation }) => evaluation?.gaps ?? []))
      .filter((gap) => gap.topic === topic)
      .map(({ label }) => label);
    return [...new Set(labels)].slice(0, COACHING_LIMITS.gapsToAimAt);
  }

  private async record(owner: Owner, id: string): Promise<CoachingRecord> {
    const record = await this.repository.find(owner.userId, id);
    if (!record) throw notFound();
    return record;
  }

  /** Checked again when the answer is charged. This saves asking the model for nothing. */
  private async assertCanPay({ userId }: Owner): Promise<void> {
    if (canAfford(await this.credits.balance(userId), COACHED_ANSWER_COST_CREDITS)) return;
    throw new AppError(
      'INSUFFICIENT_CREDITS',
      'You have no credits left for another scored answer.',
    );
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

function assertCurrent({ session }: CoachingRecord, questionNumber: number): void {
  if (session.status !== 'active' || session.questionIndex !== questionNumber - 1) throw movedOn();
}
