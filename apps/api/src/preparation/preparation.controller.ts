import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import {
  createResumeSchema,
  createTailoredResumeSchema,
  createTargetRoleSchema,
  updatePlanTaskSchema,
  type CreateResume,
  type CreateTailoredResume,
  type CreateTargetRole,
  type ProfileDraft,
  type Resume,
  type TailoredResume,
  type TargetRole,
  type UpdatePlanTask,
} from '@sanvad/contracts';
import { AppError } from '@sanvad/server';
import { z } from 'zod';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ZodPipe } from '../http/zod.pipe.js';
import { PreparationRepository } from './preparation.repository.js';
import { PreparationService } from './preparation.service.js';

const idPipe = new ZodPipe(z.uuid());

/** Resumes, and the roles someone is preparing for with their prep plans. */
@Controller('v1')
export class PreparationController {
  constructor(
    @Inject(PreparationRepository) private readonly repository: PreparationRepository,
    @Inject(PreparationService) private readonly service: PreparationService,
  ) {}

  @Get('resumes')
  async resumes(@CurrentPrincipal() { userId }: Principal): Promise<{ items: Resume[] }> {
    return { items: await this.repository.resumes(userId) };
  }

  @Post('resumes')
  @HttpCode(200)
  addResume(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(createResumeSchema)) input: CreateResume,
  ): Promise<Resume> {
    return this.service.addResume(principal, input);
  }

  @Delete('resumes/:id')
  @HttpCode(204)
  async deleteResume(
    @CurrentPrincipal() { userId }: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    if (!(await this.repository.deleteResume(userId, id)))
      throw new AppError('NOT_FOUND', 'That resume was not found.');
  }

  @Post('resumes/:id/profile-draft')
  @HttpCode(200)
  draftProfile(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<ProfileDraft> {
    return this.service.draftProfile(principal, id);
  }

  @Get('tailored-resumes')
  async tailoredResumes(
    @CurrentPrincipal() { userId }: Principal,
  ): Promise<{ items: TailoredResume[] }> {
    return { items: await this.repository.tailoredResumes(userId) };
  }

  @Post('roles/:id/tailored-resumes')
  @HttpCode(200)
  tailorResume(
    @CurrentPrincipal() principal: Principal,
    @Param('id', idPipe) roleId: string,
    @Body(new ZodPipe(createTailoredResumeSchema)) { resumeId }: CreateTailoredResume,
  ): Promise<TailoredResume> {
    return this.service.tailorResume(principal, roleId, resumeId);
  }

  @Delete('tailored-resumes/:id')
  @HttpCode(204)
  async deleteTailoredResume(
    @CurrentPrincipal() { userId }: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    if (!(await this.repository.deleteTailored(userId, id)))
      throw new AppError('NOT_FOUND', 'That resume was not found.');
  }

  @Get('roles')
  async roles(@CurrentPrincipal() { userId }: Principal): Promise<{ items: TargetRole[] }> {
    return { items: await this.repository.roles(userId) };
  }

  @Post('roles')
  @HttpCode(200)
  addRole(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodPipe(createTargetRoleSchema)) input: CreateTargetRole,
  ): Promise<TargetRole> {
    return this.service.addRole(principal, input);
  }

  @Get('roles/:id')
  async role(
    @CurrentPrincipal() { userId }: Principal,
    @Param('id', idPipe) id: string,
  ): Promise<TargetRole> {
    const role = await this.repository.role(userId, id);
    if (!role) throw new AppError('NOT_FOUND', 'That role was not found.');
    return role;
  }

  @Put('roles/:id/tasks/:taskId')
  @HttpCode(204)
  async updateTask(
    @CurrentPrincipal() { userId }: Principal,
    @Param('id', idPipe) roleId: string,
    @Param('taskId', idPipe) taskId: string,
    @Body(new ZodPipe(updatePlanTaskSchema)) { done }: UpdatePlanTask,
  ): Promise<void> {
    if (!(await this.repository.setTaskDone(userId, { roleId, taskId, done })))
      throw new AppError('NOT_FOUND', 'That task was not found.');
  }
}
