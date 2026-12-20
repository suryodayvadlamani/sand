import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  listAttemptsQuerySchema,
  nextQuestionQuerySchema,
  submitAnswerSchema,
  type Attempt,
  type AttemptPage,
  type Hint,
  type ListAttemptsQuery,
  type NextQuestionQuery,
  type PracticeStreamEvent,
  type Question,
  type SubmitAnswer as Submission,
} from '@sanvad/contracts';
import { selectNextQuestion } from '@sanvad/domain';
import { AppError } from '@sanvad/server';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { openEventStream } from '../http/event-stream.js';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { PracticeRepository, toQuestion, type QuestionRecord } from './practice.repository.js';
import { SubmitAnswer } from './submit-answer.js';

const idPipe = new ZodPipe(z.uuid());

@Controller('v1/practice')
export class PracticeController {
  constructor(
    @Inject(PracticeRepository) private readonly practice: PracticeRepository,
    @Inject(SubmitAnswer) private readonly submitAnswer: SubmitAnswer,
  ) {}

  @Get('questions/next')
  async next(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(nextQuestionQuerySchema)) query: NextQuestionQuery,
  ): Promise<Question> {
    const [questions, history] = await Promise.all([
      this.practice.activeQuestions(query.competency),
      this.practice.selectionHistory(principal.userId),
    ]);
    const question = selectNextQuestion(questions, history);
    if (!question) throw new AppError('NOT_FOUND', 'There are no questions here yet.');
    return toQuestion(question);
  }

  @Get('questions/:id/hint')
  async hint(@Param('id', idPipe) id: string): Promise<Hint> {
    const { hint } = await this.requireQuestion(id);
    return { hint };
  }

  @Post('questions/:id/skip')
  @HttpCode(204)
  async skip(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    const question = await this.requireQuestion(id);
    await this.practice.recordSkip(principal, question.id);
  }

  @Get('attempts')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodPipe(listAttemptsQuerySchema)) query: ListAttemptsQuery,
  ): Promise<AttemptPage> {
    return this.practice.listEvaluated(principal.userId, query);
  }

  @Get('attempts/:id')
  async attempt(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<Attempt> {
    const attempt = await this.practice.findAttempt(principal.userId, id);
    if (!attempt) throw new AppError('NOT_FOUND', 'That attempt was not found.');
    return attempt;
  }

  @Post('attempts')
  @HttpCode(200)
  async submit(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(submitAnswerSchema)) input: Submission,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const prepared = await this.submitAnswer.prepare(principal, input);
    const events = openEventStream<PracticeStreamEvent>(reply);
    await this.submitAnswer.run(prepared, events.send, request.id);
    events.end();
  }

  private async requireQuestion(id: string): Promise<QuestionRecord> {
    const question = await this.practice.findQuestion(id);
    if (!question) throw new AppError('NOT_FOUND', 'That question is no longer available.');
    return question;
  }
}
