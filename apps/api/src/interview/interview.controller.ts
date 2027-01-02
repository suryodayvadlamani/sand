import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import {
  answerInterviewSchema,
  startInterviewSchema,
  type AnswerInterview,
  type Interview,
  type InterviewSummary,
  type StartInterview,
} from '@sanvad/contracts';
import { AppError } from '@sanvad/server';
import { z } from 'zod';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { InterviewRepository } from './interview.repository.js';
import { InterviewService } from './interview.service.js';

const idPipe = new ZodPipe(z.uuid());

@Controller('v1')
export class InterviewController {
  constructor(
    @Inject(InterviewRepository) private readonly repository: InterviewRepository,
    @Inject(InterviewService) private readonly service: InterviewService,
  ) {}

  @Get('interviews')
  async list(@CurrentPrincipal() { userId }: Principal): Promise<{ items: InterviewSummary[] }> {
    return { items: await this.repository.list(userId) };
  }

  @Post('interviews')
  @HttpCode(200)
  start(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(startInterviewSchema)) input: StartInterview,
  ): Promise<Interview> {
    return this.service.start(principal, input);
  }

  @Get('interviews/:id')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<Interview> {
    return this.service.get(principal, id);
  }

  @Post('interviews/:id/answers')
  @HttpCode(200)
  answer(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(answerInterviewSchema)) input: AnswerInterview,
  ): Promise<Interview> {
    return this.service.answer(principal, id, input);
  }

  @Post('interviews/:id/finish')
  @HttpCode(200)
  finish(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<Interview> {
    return this.service.finish(principal, id);
  }

  @Delete('interviews/:id')
  @HttpCode(204)
  delete(@CurrentPrincipal() principal: Principal, @Param('id', idPipe) id: string): Promise<void> {
    return this.service.delete(principal, id);
  }

  /** Lives here because a role takes its interviews, and the credits they hold, with it. */
  @Delete('roles/:id')
  @HttpCode(204)
  async deleteRole(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    if (!(await this.service.deleteRole(principal, id)))
      throw new AppError('NOT_FOUND', 'That role was not found.');
  }
}
