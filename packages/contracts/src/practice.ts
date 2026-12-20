import { INPUT_LIMITS, MAX_DIMENSION_SCORE, MIN_DIMENSION_SCORE } from '@sanvad/domain';
import { z } from 'zod';
import { errorBodySchema } from './errors.js';

export const competencySchema = z.enum([
  'ownership',
  'leadership',
  'problem_solving',
  'collaboration',
  'communication',
  'role_fit',
]);
export type Competency = z.infer<typeof competencySchema>;

export const questionSchema = z
  .object({
    id: z.uuid(),
    prompt: z.string(),
    competency: competencySchema,
    difficulty: z.enum(['easy', 'medium', 'hard']),
  })
  .meta({ id: 'Question' });
export type Question = z.infer<typeof questionSchema>;

export const hintSchema = z.object({ hint: z.string() }).meta({ id: 'Hint' });
export type Hint = z.infer<typeof hintSchema>;

export const nextQuestionQuerySchema = z.strictObject({ competency: competencySchema.optional() });
export type NextQuestionQuery = z.infer<typeof nextQuestionQuerySchema>;

export const submitAnswerSchema = z
  .strictObject({
    /** Chosen by the client once per submission, so a network retry never charges twice. */
    submissionId: z.uuid(),
    questionId: z.uuid(),
    answer: z.string().trim().min(INPUT_LIMITS.answerMinChars).max(INPUT_LIMITS.answerMaxChars),
    hintUsed: z.boolean(),
    retryOfAttemptId: z.uuid().optional(),
  })
  .meta({ id: 'SubmitAnswer' });
export type SubmitAnswer = z.infer<typeof submitAnswerSchema>;

const dimensionScore = z.number().int().min(MIN_DIMENSION_SCORE).max(MAX_DIMENSION_SCORE);
export const rubricScoresSchema = z.object({
  relevance: dimensionScore,
  structure: dimensionScore,
  evidence: dimensionScore,
  depth: dimensionScore,
  clarity: dimensionScore,
});

/** Feedback text as written by the model. */
export const feedbackSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  betterAnswerOutline: z.array(z.string()),
  retryHint: z.string(),
});

export const evaluationSchema = z
  .object({
    ...feedbackSchema.shape,
    scores: rubricScoresSchema,
    overall: z.number().int().min(0).max(100),
    band: z.enum(['needs_work', 'developing', 'solid', 'strong']),
    /** True when local development used the built-in stand-in instead of a real model. */
    simulated: z.boolean(),
  })
  .meta({ id: 'Evaluation' });
export type Evaluation = z.infer<typeof evaluationSchema>;

export const attemptSchema = z
  .object({
    id: z.uuid(),
    question: questionSchema,
    answer: z.string(),
    status: z.enum(['pending', 'evaluated', 'failed']),
    evaluation: evaluationSchema.nullable(),
    hintUsed: z.boolean(),
    retryOfAttemptId: z.uuid().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Attempt' });
export type Attempt = z.infer<typeof attemptSchema>;

export const listAttemptsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** `nextCursor` from the previous page. */
  cursor: z.string().max(200).optional(),
});
export type ListAttemptsQuery = z.infer<typeof listAttemptsQuerySchema>;

export const attemptPageSchema = z
  .object({ items: z.array(attemptSchema), nextCursor: z.string().nullable() })
  .meta({ id: 'AttemptPage' });
export type AttemptPage = z.infer<typeof attemptPageSchema>;

/** Feedback received so far; every field may still be missing or incomplete. */
export const partialFeedbackSchema = feedbackSchema.partial();
export type PartialFeedback = z.infer<typeof partialFeedbackSchema>;

/** Events sent over the server-sent event stream that answers a submission. */
export const practiceStreamEventSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('started'), attemptId: z.uuid() }),
    z.object({ type: z.literal('partial'), feedback: partialFeedbackSchema }),
    z.object({
      type: z.literal('completed'),
      attempt: attemptSchema,
      creditBalance: z.number().int(),
    }),
    z.object({ type: z.literal('failed'), error: errorBodySchema.shape.error }),
  ])
  .meta({ id: 'PracticeStreamEvent' });
export type PracticeStreamEvent = z.infer<typeof practiceStreamEventSchema>;
