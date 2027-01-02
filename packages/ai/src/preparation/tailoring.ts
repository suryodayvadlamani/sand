import type { TailoredResumeContent, TargetRole } from '@sanvad/contracts';
import {
  cleanDocumentText,
  hideContactDetails,
  restoreContactDetails,
  unsupportedFigures,
  unsupportedTerms,
} from '@sanvad/domain';
import { taskRequest, type ResumeTailoring } from '../ai-tasks.js';
import { dataBlock } from '../data-block.js';
import type { StructuredRequest } from '../request.js';

const MAX_CHANGES = 8;
const MAX_GAPS = 8;

type Job = Pick<TargetRole, 'title' | 'company' | 'jobDescription' | 'requiredSkills'>;

/** The prompt, model and schema come from the `resume_tailoring` entry in ai-tasks.ts. */
export const resumeTailoringRequest = (
  resumeText: string,
  { title, company, jobDescription, requiredSkills }: Job,
): StructuredRequest<ResumeTailoring> =>
  taskRequest('resume_tailoring', {
    stableContext: 'Tailor the resume below to the job below.',
    input: [
      // Markers instead of plain removal, so the details can go back where they belong.
      dataBlock('resume', { text: hideContactDetails(resumeText).text }),
      dataBlock('job', {
        jobTitle: title,
        company: company || '(not given)',
        jobDescription: jobDescription || '(not given)',
        requiredSkills: requiredSkills.map(({ name }) => name),
      }),
    ].join('\n\n'),
  });

/** Puts contact details back, and lists what the person should check against their original. */
export function toTailoredResume(
  { text: written, summary, changes, gaps }: ResumeTailoring,
  original: string,
  { requiredSkills, niceToHave }: Pick<TargetRole, 'requiredSkills' | 'niceToHave'>,
): TailoredResumeContent {
  const { contacts } = hideContactDetails(original);
  const { text: restored, missing } = restoreContactDetails(written, contacts);
  const text = cleanDocumentText(restored);
  const terms = [...requiredSkills.map(({ name }) => name), ...niceToHave];
  return {
    text,
    summary: summary.trim(),
    changes: changes.slice(0, MAX_CHANGES),
    gaps: gaps.slice(0, MAX_GAPS),
    checks: {
      figures: unsupportedFigures(text, original),
      terms: unsupportedTerms(terms, text, original),
      missingContacts: missing,
    },
  };
}
