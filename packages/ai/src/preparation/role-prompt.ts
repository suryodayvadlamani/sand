import type { Profile } from '@sanvad/contracts';
import { taskRequest, type RolePlan } from '../ai-tasks.js';
import { dataBlock } from '../data-block.js';
import type { StructuredRequest } from '../request.js';

export type RolePlanInput = {
  profile: Omit<Profile, 'updatedAt'>;
  title: string;
  jobDescription: string;
  weeks: number;
};

/** The prompt, model and schema come from the `role_plan` entry in ai-tasks.ts. */
export const rolePlanRequest = ({
  profile,
  title,
  jobDescription,
  weeks,
}: RolePlanInput): StructuredRequest<RolePlan> =>
  taskRequest('role_plan', {
    // The profile's own target role is left out: the job below may be a different one.
    stableContext: dataBlock('candidate_background', {
      currentRole: profile.currentRole ?? '',
      experienceLevel: profile.experienceLevel,
      yearsOfExperience: profile.yearsOfExperience,
      skills: profile.skills,
      experienceSummary: profile.experienceSummary,
      projects: profile.projects ?? '',
      education: profile.education ?? '',
    }),
    input: [
      dataBlock('job', {
        jobTitle: title || '(not given)',
        jobDescription: jobDescription || '(not given)',
      }),
      dataBlock('plan_request', { weeksToPlan: weeks }),
    ].join('\n\n'),
  });
