import { Inject, Injectable } from '@nestjs/common';
import {
  resumeProfileRequest,
  resumeTailoringRequest,
  rolePlanRequest,
  toTailoredResume,
  type RolePlan,
  type StructuredRequest,
} from '@sanvad/ai';
import type {
  CreateResume,
  CreateTargetRole,
  ProfileDraft,
  Resume,
  TailoredResume,
  TargetRole,
} from '@sanvad/contracts';
import { INPUT_LIMITS, planWeeks, PREPARATION_LIMITS } from '@sanvad/domain';
import { AiService, AppError, type AiResult, type Owner } from '@sanvad/server';
import { ProfileRepository } from '../profile/profile.repository.js';
import { PreparationRepository } from './preparation.repository.js';

const MAX_REQUIRED_SKILLS = 10;
const MAX_NICE_TO_HAVE = 6;
const MAX_ROUNDS = 5;
const MAX_YEARS = 50;

/**
 * Reads and tailors resumes, and plans for roles. None of it uses credits, because
 * a credit buys an evaluated answer; the AI rate limit, the daily spend ceiling and
 * the caps on what can be saved bound the cost instead.
 */
@Injectable()
export class PreparationService {
  constructor(
    @Inject(PreparationRepository) private readonly repository: PreparationRepository,
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
    @Inject(AiService) private readonly ai: AiService,
  ) {}

  async addResume(owner: Owner, input: CreateResume): Promise<Resume> {
    if ((await this.repository.countResumes(owner.userId)) >= PREPARATION_LIMITS.maxResumes) {
      throw new AppError(
        'VALIDATION_FAILED',
        `You can keep ${PREPARATION_LIMITS.maxResumes} resumes. Delete one to add another.`,
      );
    }
    return this.repository.addResume(owner, input);
  }

  /** Suggests profile fields from a resume. The person checks and saves them. */
  async draftProfile(owner: Owner, resumeId: string): Promise<ProfileDraft> {
    await this.assertConsent(owner);
    const resume = await this.repository.resume(owner.userId, resumeId);
    if (!resume) throw new AppError('NOT_FOUND', 'That resume was not found.');
    const { output, simulated } = await this.ask(
      resumeProfileRequest(resume.text),
      owner,
      resume.id,
    );
    const years = output.yearsOfExperience;
    return {
      currentRole: clip(output.currentRole, INPUT_LIMITS.currentRoleMaxChars),
      experienceLevel: output.experienceLevel,
      yearsOfExperience:
        years === null ? null : Math.min(MAX_YEARS, Math.max(0, Math.floor(years))),
      skills: output.skills
        .map((skill) => clip(skill, INPUT_LIMITS.skillMaxChars))
        // The form separates skills with commas.
        .map((skill) => skill.replaceAll(',', ' ').trim())
        .filter(Boolean)
        .slice(0, INPUT_LIMITS.maxSkills),
      experienceSummary: clip(output.experienceSummary, INPUT_LIMITS.experienceMaxChars),
      projects: clip(output.projects, INPUT_LIMITS.projectsMaxChars),
      education: clip(output.education, INPUT_LIMITS.educationMaxChars),
      simulated,
    };
  }

  /** Writes a version of a resume for one role. Claims the original doesn't make are flagged. */
  async tailorResume(owner: Owner, roleId: string, resumeId: string): Promise<TailoredResume> {
    await this.assertConsent(owner);
    const [role, resume, count] = await Promise.all([
      this.repository.role(owner.userId, roleId),
      this.repository.resume(owner.userId, resumeId),
      this.repository.countTailored(owner.userId, roleId),
    ]);
    if (!role) throw roleNotFound();
    if (!resume) throw new AppError('NOT_FOUND', 'That resume was not found.');
    if (count >= PREPARATION_LIMITS.maxTailoredPerRole) {
      throw new AppError(
        'VALIDATION_FAILED',
        `You can keep ${PREPARATION_LIMITS.maxTailoredPerRole} versions for a role. Delete one to make another.`,
      );
    }
    const { output, simulated } = await this.ask(
      resumeTailoringRequest(resume.text, role),
      owner,
      resume.id,
    );
    const content = toTailoredResume(output, resume.text, role);
    if (content.text.length < PREPARATION_LIMITS.resumeMinChars) {
      throw new AppError('AI_UNAVAILABLE', 'We could not tailor your resume. Please try again.');
    }
    const saved = await this.repository.addTailored(
      owner,
      { id: role.id, title: role.title },
      { ...content, basedOn: resume.title, simulated },
    );
    if (!saved) throw roleNotFound();
    return saved;
  }

  async addRole(owner: Owner, input: CreateTargetRole): Promise<TargetRole> {
    await this.assertConsent(owner);
    const [profile, count] = await Promise.all([
      this.profiles.find(owner.userId),
      this.repository.countRoles(owner.userId),
    ]);
    if (!profile) {
      throw new AppError('VALIDATION_FAILED', 'Fill in your profile before adding a role.');
    }
    if (count >= PREPARATION_LIMITS.maxRoles) {
      throw new AppError(
        'VALIDATION_FAILED',
        `You can prepare for ${PREPARATION_LIMITS.maxRoles} roles. Delete one to add another.`,
      );
    }
    const weeks = planWeeks(input.interviewDate);
    const { output, simulated } = await this.ask(
      rolePlanRequest({ ...input, profile, weeks }),
      owner,
    );
    const plan = usableWeeks(output, weeks);
    if (plan.length === 0) {
      throw new AppError('AI_UNAVAILABLE', 'We could not write a plan. Please try again.');
    }
    return this.repository.addRole(owner, {
      title: output.title.trim() || input.title || 'Target role',
      company: output.company.trim(),
      summary: output.summary.trim(),
      jobDescription: input.jobDescription,
      interviewDate: input.interviewDate,
      requiredSkills: output.requiredSkills.slice(0, MAX_REQUIRED_SKILLS),
      niceToHave: output.niceToHave.slice(0, MAX_NICE_TO_HAVE),
      rounds: output.rounds.slice(0, MAX_ROUNDS),
      weeks: plan,
      simulated,
    });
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

const roleNotFound = () => new AppError('NOT_FOUND', 'That role was not found.');

const clip = (text: string, maxChars: number): string => text.trim().slice(0, maxChars).trim();

function usableWeeks(plan: RolePlan, weeks: number): RolePlan['weeks'] {
  return plan.weeks
    .map(({ focus, tasks }) => ({
      focus: focus.trim(),
      tasks: tasks
        .filter(({ text }) => text.trim() !== '')
        .slice(0, PREPARATION_LIMITS.maxTasksPerWeek),
    }))
    .filter(({ tasks }) => tasks.length > 0)
    .slice(0, weeks);
}
