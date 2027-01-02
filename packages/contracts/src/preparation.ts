import { PREPARATION_LIMITS, STUDY_TOPICS } from '@sanvad/domain';
import { z } from 'zod';
import { experienceLevelSchema } from './profile.js';

const LIMITS = PREPARATION_LIMITS;

export const createResumeSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(LIMITS.resumeTitleMaxChars),
    /** Text read from the file on the person's device. The file itself is never sent. */
    text: z.string().trim().min(LIMITS.resumeMinChars).max(LIMITS.resumeMaxChars),
  })
  .meta({ id: 'CreateResume' });
export type CreateResume = z.infer<typeof createResumeSchema>;

export const resumeSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    text: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Resume' });
export type Resume = z.infer<typeof resumeSchema>;
export const resumeListSchema = z
  .object({ items: z.array(resumeSchema) })
  .meta({ id: 'ResumeList' });

/** Profile fields read from a resume, for the person to check. Empty means the resume doesn't say. */
export const profileDraftSchema = z
  .object({
    currentRole: z.string(),
    experienceLevel: experienceLevelSchema,
    yearsOfExperience: z.number().int().nullable(),
    skills: z.array(z.string()),
    experienceSummary: z.string(),
    projects: z.string(),
    education: z.string(),
    simulated: z.boolean(),
  })
  .meta({ id: 'ProfileDraft' });
export type ProfileDraft = z.infer<typeof profileDraftSchema>;

export const createTargetRoleSchema = z
  .strictObject({
    title: z.string().trim().max(120),
    jobDescription: z.string().trim().max(LIMITS.jobDescriptionMaxChars),
    interviewDate: z.iso.date().nullable(),
  })
  .refine(({ title, jobDescription }) => title !== '' || jobDescription !== '', {
    path: ['title'],
    error: 'Add a role title or a job description.',
  })
  .meta({ id: 'CreateTargetRole' });
export type CreateTargetRole = z.infer<typeof createTargetRoleSchema>;

export const studyTopicSchema = z.enum(STUDY_TOPICS);

export const requiredSkillSchema = z.object({
  name: z.string(),
  /** Whether the person's profile shows this skill. */
  shown: z.boolean(),
});
export type RequiredSkill = z.infer<typeof requiredSkillSchema>;
export const interviewRoundSchema = z.object({ name: z.string(), tests: z.string() });
export type InterviewRound = z.infer<typeof interviewRoundSchema>;

export const planTaskSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  topic: studyTopicSchema,
  done: z.boolean(),
});
export type PlanTask = z.infer<typeof planTaskSchema>;
export const planWeekSchema = z.object({
  week: z.number().int(),
  focus: z.string(),
  tasks: z.array(planTaskSchema),
});
export type PlanWeek = z.infer<typeof planWeekSchema>;

export const targetRoleSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    company: z.string(),
    summary: z.string(),
    jobDescription: z.string(),
    interviewDate: z.iso.date().nullable(),
    requiredSkills: z.array(requiredSkillSchema),
    niceToHave: z.array(z.string()),
    matchPercent: z.number().int().min(0).max(100),
    rounds: z.array(interviewRoundSchema),
    plan: z.array(planWeekSchema),
    /** True when local development used the built-in stand-in instead of a real model. */
    simulated: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'TargetRole' });
export type TargetRole = z.infer<typeof targetRoleSchema>;
export const targetRoleListSchema = z
  .object({ items: z.array(targetRoleSchema) })
  .meta({ id: 'TargetRoleList' });

export const createTailoredResumeSchema = z
  .strictObject({ resumeId: z.uuid() })
  .meta({ id: 'CreateTailoredResume' });
export type CreateTailoredResume = z.infer<typeof createTailoredResumeSchema>;

export const tailoredResumeContentSchema = z.object({
  text: z.string(),
  /** One line on how this version is angled. */
  summary: z.string(),
  changes: z.array(z.string()),
  /** What the job asks for that the resume does not show. Listed, never added. */
  gaps: z.array(z.string()),
  /** Found by comparing with the original in code. The person should check each one. */
  checks: z.object({
    /** Figures that are not in the original. */
    figures: z.array(z.string()),
    /** The job's own words that are not in the original. */
    terms: z.array(z.string()),
    /** Contact details that were left out. */
    missingContacts: z.array(z.string()),
  }),
});
export type TailoredResumeContent = z.infer<typeof tailoredResumeContentSchema>;

export const tailoredResumeSchema = z
  .object({
    id: z.uuid(),
    role: z.object({ id: z.uuid(), title: z.string() }),
    /** Title of the resume it was made from, which may have been deleted since. */
    basedOn: z.string(),
    ...tailoredResumeContentSchema.shape,
    /** True when local development used the built-in stand-in instead of a real model. */
    simulated: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'TailoredResume' });
export type TailoredResume = z.infer<typeof tailoredResumeSchema>;
export const tailoredResumeListSchema = z
  .object({ items: z.array(tailoredResumeSchema) })
  .meta({ id: 'TailoredResumeList' });

export const updatePlanTaskSchema = z
  .strictObject({ done: z.boolean() })
  .meta({ id: 'UpdatePlanTask' });
export type UpdatePlanTask = z.infer<typeof updatePlanTaskSchema>;
