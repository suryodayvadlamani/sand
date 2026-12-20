import { competencySchema, experienceLevelSchema, rubricScoresSchema } from '@sanvad/contracts';
import { z } from 'zod';

/** One answer scored by a person, used to compare models and prompt changes. */
export const evaluationCaseSchema = z.strictObject({
  id: z.string().min(1),
  question: z.strictObject({
    prompt: z.string().min(1),
    competency: competencySchema,
    difficulty: z.enum(['easy', 'medium', 'hard']),
    lookFor: z.array(z.string()),
  }),
  profile: z
    .strictObject({
      targetRole: z.string(),
      experienceLevel: experienceLevelSchema,
      yearsOfExperience: z.number().int(),
      skills: z.array(z.string()),
      experienceSummary: z.string(),
    })
    .nullable(),
  answer: z.string().min(1),
  humanScores: rubricScoresSchema,
});
export const evaluationSetSchema = z.strictObject({
  /** `placeholder` sets exist to prove the runner works and must not decide anything. */
  source: z.enum(['placeholder', 'hand_scored']),
  cases: z.array(evaluationCaseSchema).min(1),
});
export type EvaluationCase = z.infer<typeof evaluationCaseSchema>;
export type EvaluationSet = z.infer<typeof evaluationSetSchema>;
