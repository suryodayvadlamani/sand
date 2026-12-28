import type { Profile, Question } from '@sanvad/contracts';
import { taskRequest, type PracticeFeedback } from '../ai-tasks.js';
import { dataBlock } from '../data-block.js';
import type { StructuredRequest } from '../request.js';

export type PracticeFeedbackInput = {
  question: Pick<Question, 'prompt' | 'competency' | 'difficulty'> & { lookFor: readonly string[] };
  answer: string;
  profile: Pick<
    Profile,
    'targetRole' | 'experienceLevel' | 'yearsOfExperience' | 'skills' | 'experienceSummary'
  > | null;
};

const NO_PROFILE = { note: 'The person has not filled in a profile.' };

/** The prompt, model and schema come from the `practice_feedback` entry in ai-tasks.ts. */
export function practiceFeedbackRequest(
  input: PracticeFeedbackInput,
): StructuredRequest<PracticeFeedback> {
  const { question, answer, profile } = input;
  return taskRequest('practice_feedback', {
    stableContext: dataBlock(
      'candidate_background',
      profile
        ? {
            targetRole: profile.targetRole,
            experienceLevel: profile.experienceLevel,
            yearsOfExperience: profile.yearsOfExperience,
            skills: profile.skills,
            experienceSummary: profile.experienceSummary,
          }
        : NO_PROFILE,
    ),
    input: [
      dataBlock('interview_question', {
        question: question.prompt,
        competency: question.competency,
        difficulty: question.difficulty,
        strongAnswersCover: question.lookFor,
      }),
      dataBlock('candidate_answer', { answer }),
    ].join('\n\n'),
  });
}
