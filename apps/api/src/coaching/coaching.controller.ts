import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import {
  answerCoachingSchema,
  coachingQuestionRefSchema,
  startCoachingSchema,
  type AnswerCoaching,
  type CoachingQuestionRef,
  type CoachingSession,
  type CoachingSummary,
  type StartCoaching,
} from '@sanvad/contracts';
import { z } from 'zod';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { CoachingRepository, toCoachingSummary } from './coaching.repository.js';
import { CoachingService } from './coaching.service.js';

const idPipe = new ZodPipe(z.uuid());
const questionPipe = new ZodPipe(coachingQuestionRefSchema);

@Controller('v1/coaching')
export class CoachingController {
  constructor(
    @Inject(CoachingRepository) private readonly repository: CoachingRepository,
    @Inject(CoachingService) private readonly service: CoachingService,
  ) {}

  @Get()
  async list(@CurrentPrincipal() { userId }: Principal): Promise<{ items: CoachingSummary[] }> {
    return { items: (await this.repository.all(userId)).map(toCoachingSummary) };
  }

  @Post()
  @HttpCode(200)
  start(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(startCoachingSchema)) input: StartCoaching,
  ): Promise<CoachingSession> {
    return this.service.start(principal, input);
  }

  @Get(':id')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<CoachingSession> {
    return this.service.get(principal, id);
  }

  @Post(':id/answers')
  @HttpCode(200)
  answer(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(answerCoachingSchema)) input: AnswerCoaching,
  ): Promise<CoachingSession> {
    return this.service.answer(principal, id, input);
  }

  @Post(':id/hint')
  @HttpCode(200)
  hint(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
    @Body(questionPipe) { questionNumber }: CoachingQuestionRef,
  ): Promise<CoachingSession> {
    return this.service.hint(principal, id, questionNumber);
  }

  @Post(':id/next')
  @HttpCode(200)
  next(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
    @Body(questionPipe) { questionNumber }: CoachingQuestionRef,
  ): Promise<CoachingSession> {
    return this.service.next(principal, id, questionNumber);
  }

  @Post(':id/finish')
  @HttpCode(200)
  finish(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<CoachingSession> {
    return this.service.finish(principal, id);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentPrincipal() principal: Principal, @Param('id', idPipe) id: string): Promise<void> {
    return this.service.delete(principal, id);
  }
}
