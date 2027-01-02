import { taskRequest, type ResumeProfile } from '../ai-tasks.js';
import { dataBlock } from '../data-block.js';
import type { StructuredRequest } from '../request.js';

/** The prompt, model and schema come from the `resume_profile` entry in ai-tasks.ts. */
export const resumeProfileRequest = (resumeText: string): StructuredRequest<ResumeProfile> =>
  taskRequest('resume_profile', {
    stableContext: 'Read the resume below and fill in the profile.',
    input: dataBlock('resume', { text: resumeText }),
  });
